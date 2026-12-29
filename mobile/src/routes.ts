export const TABS = [
  { path: "/dashboard", label: "Home", icon: "home" },
  { path: "/challenges", label: "Battles", icon: "battles" },
  { path: "/map", label: "Map", icon: "map" },
  { path: "/corporate", label: "Corporate", icon: "corporate" },
  { path: "/leaderboard", label: "Ranks", icon: "ranks" },
] as const;

export type Theme = "light" | "dark";

/** Same colours as the web app's light and dark looks (apps/web/src/index.css). */
export const COLORS = {
  dark: { page: "#0c0e0f", bar: "#1b1f20", text: "#f6f8f6", quiet: "#a9b0ac" },
  light: { page: "#e9ecea", bar: "#ffffff", text: "#101312", quiet: "#5a625d" },
};

/** Pages opened from a tab keep that tab lit. */
const PARENTS: Record<string, string> = {
  "/steps": "/dashboard",
  "/profile": "/dashboard",
  "/teams": "/challenges",
};

/** Which tab a web page belongs to, or -1 for pages without a tab bar. */
export function tabIndex(path: string): number {
  return TABS.findIndex((tab) => tab.path === (PARENTS[path] ?? path));
}

/**
 * Runs inside the web app: hides its own bottom bar, reports page changes, and
 * lets the native bar change page without a reload. Light or dark is reported
 * too, so the native parts match.
 */
export const WEB_BRIDGE = `(function () {
  if (window.fitlitGo || !window.ReactNativeWebView) return;
  var report = function () {
    window.ReactNativeWebView.postMessage(JSON.stringify({
      path: location.pathname,
      theme: document.documentElement.classList.contains("light") ? "light" : "dark"
    }));
  };
  ["pushState", "replaceState"].forEach(function (name) {
    var original = history[name];
    history[name] = function () {
      var result = original.apply(this, arguments);
      report();
      return result;
    };
  });
  window.addEventListener("popstate", report);
  window.fitlitGo = function (path) {
    if (location.pathname === path) return window.scrollTo({ top: 0, behavior: "smooth" });
    var idx = (history.state && history.state.idx) || 0;
    history.pushState({ usr: null, key: String(Date.now()), idx: idx + 1 }, "", path);
    window.dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
    window.scrollTo(0, 0);
  };
  var hideWebBar = function () {
    var style = document.createElement("style");
    style.textContent = "nav.fixed.bottom-0{display:none!important}";
    document.head.appendChild(style);
    new MutationObserver(report).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    report();
  };
  if (document.head) hideWebBar();
  else document.addEventListener("DOMContentLoaded", hideWebBar);
})();
true;`;
