import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { initFirebase } from "../firebase";
import { Landing } from "./Landing";
import "./landing.css";

initFirebase();

const root = document.getElementById("root");
if (!root) {
  throw new Error("root element missing");
}

createRoot(root).render(
  <StrictMode>
    <Landing />
  </StrictMode>,
);
