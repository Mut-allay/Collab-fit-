/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: "./src/setupTests.ts",
    // Placeholder Firebase config so modules importing src/lib/firebase.ts can
    // load in tests without a real .env file (tests never reach Firebase).
    env: {
      VITE_FIREBASE_API_KEY: "test-api-key",
      VITE_FIREBASE_AUTH_DOMAIN: "test.firebaseapp.com",
      VITE_FIREBASE_PROJECT_ID: "test-project",
      VITE_FIREBASE_STORAGE_BUCKET: "test-project.appspot.com",
      VITE_FIREBASE_MESSAGING_SENDER_ID: "000000000000",
      VITE_FIREBASE_APP_ID: "1:000000000000:web:test",
      VITE_FIREBASE_MEASUREMENT_ID: "",
    },
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      exclude: [
        "node_modules/",
        "src/setupTests.ts",
        "**/*.d.ts",
        "**/*.config.*",
        "**/coverage/**",
      ],
    },
  },
  resolve: {
    alias: [
      {
        find: "@/src",
        replacement: path.resolve(__dirname, "./src/overhaul/src"),
      },
      { find: "@", replacement: path.resolve(__dirname, "./src") },
      {
        find: "@fitspark/shared",
        replacement: path.resolve(__dirname, "../../packages/shared/src"),
      },
      { find: "~", replacement: path.resolve(__dirname, "../../node_modules") },
    ],
  },
  build: {
    // The Firebase SDK alone is ~530 kB minified; everything else is well under.
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        // Large libraries get their own long-cached chunks.
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("/firebase/") || id.includes("/@firebase/")) return "firebase";
          if (id.includes("/framer-motion/") || id.includes("/motion-")) return "motion";
          if (/\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) return "react";
          return undefined;
        },
      },
    },
  },
});
