/**
 * The Social feed still shows placeholder (hard-coded) posts. It stays hidden
 * from routes and navigation until it's backed by real data. Set
 * VITE_SHOW_DEMO_SCREENS=true in a local .env to preview it.
 */
export const SHOW_DEMO_SCREENS = import.meta.env.VITE_SHOW_DEMO_SCREENS === "true";
