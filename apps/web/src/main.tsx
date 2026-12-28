import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000 },
  },
});

function render() {
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </React.StrictMode>
  );
}

// Dev server only: skip the login screen (see lib/localTestMode.ts).
if (import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === "true") {
  import("@/lib/localTestMode")
    .then(({ startLocalTestMode }) => startLocalTestMode())
    .catch((error) => console.error("Local test mode failed:", error))
    .finally(render);
} else {
  render();
}
