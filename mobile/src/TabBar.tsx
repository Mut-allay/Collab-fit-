import { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { COLORS, TABS, type Theme } from "./routes";

const BAR = 62;
const BALL = 54;
const NOTCH = 58; // half the notch's width

const stroke = { fill: "none", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function Icon({ name, color }: { name: (typeof TABS)[number]["icon"]; color: string }) {
  const p = { ...stroke, stroke: color };
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      {name === "home" && <Path {...p} d="M3 11 12 4l9 7v8a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />}
      {name === "battles" && <Path {...p} d="M13 3 5 14h6l-1 7 9-12h-6z" />}
      {name === "map" && (
        <>
          <Path {...p} d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z" />
          <Circle {...p} cx={12} cy={9.5} r={2.5} />
        </>
      )}
      {name === "corporate" && (
        <>
          <Rect {...p} x={3} y={8} width={18} height={12} rx={2} />
          <Path {...p} d="M9 8V5h6v3M3 13h18" />
        </>
      )}
      {name === "ranks" && (
        <Path {...p} d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 5 3.5 5M17 6h3c0 3-1 5-3.5 5M12 14v4M8 20h8" />
      )}
    </Svg>
  );
}

type Props = { active: number; theme: Theme; onPress: (path: string) => void };

/** Bottom bar whose notch slides under the raised button of the open tab. */
export function TabBar({ active, theme, onPress }: Props) {
  const color = COLORS[theme];
  const { width } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const height = BAR + Math.max(bottom, 10);
  const tab = width / TABS.length;
  const position = useRef(new Animated.Value(active)).current;

  useEffect(() => {
    Animated.spring(position, { toValue: active, useNativeDriver: true, damping: 17, stiffness: 190 }).start();
  }, [active, position]);

  // The bar is drawn three screens wide with the notch in the middle, then slid.
  const mid = width * 1.5;
  const path =
    `M0 0H${mid - NOTCH}c18 0 18 35 ${NOTCH} 35s${NOTCH - 18}-35 ${NOTCH}-35` +
    `H${width * 3}V${height}H0Z`;
  const slide = position.interpolate({
    inputRange: [0, TABS.length - 1],
    outputRange: [tab / 2 - mid, width - tab / 2 - mid],
  });
  const ball = position.interpolate({
    inputRange: [0, TABS.length - 1],
    outputRange: [tab / 2 - BALL / 2, width - tab / 2 - BALL / 2],
  });

  return (
    <View style={[styles.bar, { height }]} pointerEvents="box-none">
      <Animated.View
        style={[styles.layer, { width: width * 3, transform: [{ translateX: slide }] }]}
        pointerEvents="none"
      >
        <Svg width={width * 3} height={height}>
          <Path d={path} fill={color.bar} />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.ball, { transform: [{ translateX: ball }] }]} pointerEvents="none" />
      <View style={styles.row}>
        {TABS.map((item, index) => {
          const on = index === active;
          // Each icon rises as the button arrives under it.
          const lift = position.interpolate({
            inputRange: [index - 1, index, index + 1],
            outputRange: [0, -27, 0],
            extrapolate: "clamp",
          });
          return (
            <Pressable
              key={item.path}
              accessibilityRole="tab"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: on }}
              style={styles.tab}
              onPress={() => {
                void Haptics.selectionAsync().catch(() => {});
                onPress(item.path);
              }}
            >
              <Animated.View style={{ transform: [{ translateY: lift }] }}>
                <Icon name={item.icon} color={on ? "#182000" : color.quiet} />
              </Animated.View>
              <Text style={[styles.label, { color: on ? color.text : color.quiet }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: "absolute", left: 0, right: 0, bottom: 0 },
  layer: { position: "absolute", left: 0, top: 0 },
  ball: {
    position: "absolute",
    left: 0,
    top: -28,
    width: BALL,
    height: BALL,
    borderRadius: BALL / 2,
    backgroundColor: "#cafd00",
  },
  row: { flexDirection: "row" },
  tab: { flex: 1, alignItems: "center", paddingTop: 14, gap: 4, minHeight: BAR },
  label: { fontSize: 12, fontWeight: "700" },
});
