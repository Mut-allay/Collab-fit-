import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, BackHandler, Pressable, StyleSheet, Text, View } from "react-native";
import Constants from "expo-constants";
import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import type { WebViewMessageEvent } from "react-native-webview";
import { TabBar } from "./TabBar";
import { COLORS, tabIndex, WEB_BRIDGE, type Theme } from "./routes";
import { usePedometer } from "./usePedometer";

const WEB_URL = String(Constants.expoConfig?.extra?.webUrl);
const WEB_HOST = new URL(WEB_URL).host;
// A new address each launch, so the phone never opens an old saved copy.
const START_URL = `${WEB_URL}/?t=${Date.now()}`;

/** The Fit & Lit web app inside native navigation. */
export function WebApp() {
  const web = useRef<WebView<object>>(null);
  const insets = useSafeAreaInsets();
  const [path, setPath] = useState("/");
  const [theme, setTheme] = useState<Theme>("dark");
  const [failed, setFailed] = useState(false);
  const canGoBack = useRef(false);
  const busy = useRef(false);
  const active = tabIndex(path);
  const page = { backgroundColor: COLORS[theme].page };

  // apps/web/src/lib/stepSource.ts asks for steps and listens for this event.
  const setRunning = usePedometer(
    useCallback((added: number) => {
      web.current?.injectJavaScript(
        `window.dispatchEvent(new CustomEvent("fitlit-steps", { detail: ${added} })); true;`
      );
    }, [])
  );

  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!canGoBack.current) return false;
      web.current?.goBack();
      return true;
    });
    return () => back.remove();
  }, []);

  const onMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const message = JSON.parse(event.nativeEvent.data) as { path?: unknown; theme?: unknown; pedometer?: unknown };
      if (typeof message.path === "string") setPath(message.path);
      if (message.theme === "light" || message.theme === "dark") setTheme(message.theme);
      if (typeof message.pedometer === "boolean") void setRunning(message.pedometer);
    } catch {
      // Not one of our messages.
    }
  }, [setRunning]);

  /** Google refuses to show its sign-in pages inside an app's web view. */
  const explainGoogleSignIn = () => {
    if (busy.current) return;
    busy.current = true;
    const done = () => {
      busy.current = false;
      web.current?.reload();
    };
    Alert.alert(
      "Use your email here",
      "Google sign-in doesn't work inside Expo Go. Log in with your email and password. " +
        "If you've only used Google before, tap \"Forgot password\" to set one for the same account.",
      [{ text: "OK", onPress: done }],
      { onDismiss: done }
    );
  };

  /** Connecting Google Health happens in the phone's browser, then we refresh. */
  const openInBrowser = async (url: string) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await WebBrowser.openBrowserAsync(url);
    } finally {
      busy.current = false;
      web.current?.reload();
    }
  };

  if (failed) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Can't reach Fit & Lit</Text>
        <Text style={styles.text}>Check your internet connection, then try again.</Text>
        <Pressable accessibilityRole="button" style={styles.button} onPress={() => setFailed(false)}>
          <Text style={styles.buttonText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.fill, page, { paddingTop: insets.top }]}>
      <StatusBar style={theme === "light" ? "dark" : "light"} />
      <WebView<object>
        ref={web}
        source={{ uri: START_URL }}
        style={[styles.fill, page]}
        containerStyle={[styles.fill, page]}
        injectedJavaScriptBeforeContentLoaded={WEB_BRIDGE}
        injectedJavaScript={WEB_BRIDGE}
        onMessage={onMessage}
        onNavigationStateChange={(state) => {
          canGoBack.current = state.canGoBack;
        }}
        onShouldStartLoadWithRequest={(request) => {
          if (request.isTopFrame === false || !/^https?:/.test(request.url)) return true;
          const url = new URL(request.url);
          if (url.pathname.startsWith("/__/auth/handler")) {
            explainGoogleSignIn();
            return false;
          }
          if (url.host === WEB_HOST) return true;
          void openInBrowser(request.url);
          return false;
        }}
        onError={() => setFailed(true)}
        startInLoadingState
        renderLoading={() => (
          <View style={[StyleSheet.absoluteFill, styles.center]}>
            <ActivityIndicator color="#cafd00" size="large" />
          </View>
        )}
        allowsBackForwardNavigationGestures
        geolocationEnabled
        bounces={false}
        overScrollMode="never"
        setSupportMultipleWindows={false}
        textZoom={100}
      />
      {active >= 0 ? (
        <TabBar
          active={active}
          theme={theme}
          onPress={(to) => web.current?.injectJavaScript(`window.fitlitGo(${JSON.stringify(to)}); true;`)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 32, backgroundColor: "#0c0e0f" },
  title: { color: "#f6f8f6", fontSize: 22, fontWeight: "800" },
  text: { color: "#a9b0ac", fontSize: 16, textAlign: "center" },
  button: { backgroundColor: "#cafd00", borderRadius: 99, paddingVertical: 15, paddingHorizontal: 32, marginTop: 8 },
  buttonText: { color: "#182000", fontSize: 17, fontWeight: "800" },
});
