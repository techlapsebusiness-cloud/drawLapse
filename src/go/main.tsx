import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { GoView } from "./GoView";

const root = document.getElementById("root");
if (!root) throw new Error("root element missing");

createRoot(root).render(
  <StrictMode>
    <GoView />
  </StrictMode>,
);
