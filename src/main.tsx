import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { initFirebase } from "./firebase";
import { AuthGate } from "./ui/AuthGate";
import { Dashboard } from "./ui/Dashboard";
import { canonicalPath, isDashboardPath } from "./routes";
import { startPlan } from "./plan";
import "./index.css";

initFirebase();

if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js").catch(() => {
      /* offline cache is best-effort */
    });
  });
}

const root = document.getElementById("root");
if (!root) {
  throw new Error("root element missing");
}

startPlan();

const next = canonicalPath(location.pathname);
if (next) history.replaceState(null, "", next + location.search);

const dashboard = isDashboardPath(location.pathname) || location.pathname === "/";

createRoot(root).render(
  <StrictMode>
    <AuthGate>{dashboard ? <Dashboard /> : <App />}</AuthGate>
  </StrictMode>,
);
