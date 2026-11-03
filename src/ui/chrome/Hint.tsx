import { useEffect, useState } from "react";
import { getToolHint } from "../../shortcuts";
import { useUI } from "../store";
import type { Chrome } from "./useChrome";
import styles from "./chrome.module.css";

export function Hint({ chrome }: { chrome: Chrome }) {
  const tool = useUI((s) => s.tool);
  const selectMode = useUI((s) => s.selectMode);
  const recognizeStrokes = useUI((s) => s.recognizeStrokes);
  const [visible, setVisible] = useState(true);
  const [fade, setFade] = useState(false);
  const base = getToolHint(tool, selectMode, recognizeStrokes);
  const text =
    chrome.anyPointerCoarse && chrome.compact && (tool === "hand" || tool === "select")
      ? `${base} · Two fingers undo · three fingers redo`
      : base;

  useEffect(() => {
    setVisible(true);
    setFade(false);
    const hide = window.setTimeout(() => {
      if (chrome.reduceMotion) {
        setVisible(false);
        return;
      }
      setFade(true);
    }, 3000);
    const gone = window.setTimeout(() => setVisible(false), chrome.reduceMotion ? 3000 : 3180);
    return () => {
      window.clearTimeout(hide);
      window.clearTimeout(gone);
    };
  }, [tool, selectMode, recognizeStrokes, chrome.reduceMotion, chrome.anyPointerCoarse, chrome.compact]);

  if (!visible) return null;
  return (
    <p className={styles.hint} data-fade={fade ? "out" : "in"} id="chrome-hint">
      {text}
    </p>
  );
}
