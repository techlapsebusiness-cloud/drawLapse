import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LegalView } from "./LegalView";

const root = document.getElementById("root");
if (!root) throw new Error("root element missing");

createRoot(root).render(
  <StrictMode>
    <LegalView />
  </StrictMode>,
);
