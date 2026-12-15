import { useEffect } from "react";
import { createAutosave } from "./canvas/autosave";
import { getScene, loadDoc, subscribeDoc } from "./canvas/doc";
import { redo, undo } from "./canvas/history";
import { loadScene, saveScene } from "./canvas/persist";
import { emptyScene, SceneVersionError } from "./canvas/scene";
import { AccountSheet } from "./ui/AccountSheet";
import { CanvasView } from "./ui/CanvasView";
import { Panel } from "./ui/Panel";
import { Rail } from "./ui/Rail";
import { RAIL_GROUPS } from "./ui/shellConfig";
import { useUI } from "./ui/store";
import { TopBar } from "./ui/TopBar";
import styles from "./ui/shell.module.css";

const TOOL_KEYS = new Map(RAIL_GROUPS.flat().map((item) => [item.key.toLowerCase(), item.tool]));

function typing(t: EventTarget | null): boolean {
  return t instanceof HTMLElement && (t.isContentEditable || t.tagName === "INPUT" || t.tagName === "TEXTAREA");
}

export default function App() {
  useEffect(() => {
    const ui = useUI.getState();
    let blocked = false;
    const autosave = createAutosave({
      save: () => saveScene(getScene()),
      onState: (state) => useUI.getState().setSaveState(state),
      setTimer: (fn, ms) => window.setTimeout(fn, ms),
      clearTimer: (handle) => window.clearTimeout(handle as number),
    });
    const stopDoc = subscribeDoc((change) => {
      if (change !== "load" && !blocked) autosave.change();
      const panel = useUI.getState().panel;
      if (panel.kind === "properties" && !getScene().items.some((item) => item.id === panel.itemId)) {
        useUI.getState().dispatchPanel({ type: "clear" });
      }
    });
    loadScene()
      .then((scene) => loadDoc(scene ?? emptyScene()))
      .catch((err: unknown) => {
        blocked = err instanceof SceneVersionError;
        ui.setSaveState(blocked ? "blocked" : "error");
        loadDoc(emptyScene());
      });

    const onKey = (e: KeyboardEvent): void => {
      if (typing(e.target)) return;
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (mod && key === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && key === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (mod || e.altKey || e.repeat) return;
      const tool = TOOL_KEYS.get(key);
      if (tool) useUI.getState().setTool(tool);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      stopDoc();
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div className={styles.app}>
      <TopBar />
      <Rail />
      <CanvasView />
      <Panel />
      <AccountSheet />
    </div>
  );
}
