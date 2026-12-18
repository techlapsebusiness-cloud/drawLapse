import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { initFirebase } from "./firebase";
import { AuthGate } from "./ui/AuthGate";
import { Gallery } from "./ui/Gallery";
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

const gallery = location.pathname === "/canvases" || location.pathname === "/canvases/";

createRoot(root).render(
  <StrictMode>
    <AuthGate>{gallery ? <Gallery /> : <App />}</AuthGate>
  </StrictMode>,
);
