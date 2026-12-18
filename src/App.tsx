import { useEffect } from "react";
import { createAutosave } from "./canvas/autosave";
import { getScene, isInteracting, loadDoc, subscribeDoc } from "./canvas/doc";
import { redo, undo } from "./canvas/history";
import { loadScene, saveScene } from "./canvas/persist";
import { emptyScene, SceneVersionError, STROKE_STYLES, warmEncoding } from "./canvas/scene";
import { AccountSheet } from "./ui/AccountSheet";
import { CanvasModal } from "./ui/CanvasModal";
import { CanvasView } from "./ui/CanvasView";
import { Panel } from "./ui/Panel";
import { PenPopovers } from "./ui/PenPopovers";
import { Rail } from "./ui/Rail";
import { stepSize } from "./ui/settings";
import { RAIL_GROUPS } from "./ui/shellConfig";
import { useUI } from "./ui/store";
import { TopBar } from "./ui/TopBar";
import styles from "./ui/shell.module.css";

const TOOL_KEYS = new Map(RAIL_GROUPS.flat().map((item) => [item.key.toLowerCase(), item.tool]));

/** Idle-time work never waits longer than this for the browser to report idle. */
const IDLE_TIMEOUT_MS = 1000;
/** Per-slice budget when requestIdleCallback is unavailable. */
const FALLBACK_SLICE_MS = 8;

function whenIdle(fn: (hasTime: () => boolean) => void): void {
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(
      (deadline) => {
        const end = performance.now() + FALLBACK_SLICE_MS;
        fn(deadline.didTimeout ? () => performance.now() < end : () => deadline.timeRemaining() > 1);
      },
      { timeout: IDLE_TIMEOUT_MS },
    );
    return;
  }
  window.setTimeout(() => {
    const end = performance.now() + FALLBACK_SLICE_MS;
    fn(() => performance.now() < end);
  }, 0);
}

function typing(t: EventTarget | null): boolean {
  return t instanceof HTMLElement && (t.isContentEditable || t.tagName === "INPUT" || t.tagName === "TEXTAREA");
}

export default function App() {
  const theme = useUI((s) => s.theme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const ui = useUI.getState();
    let blocked = false;
    let disposed = false;
    const autosave = createAutosave({
      save: () => saveScene(getScene()),
      onState: (state) => useUI.getState().setSaveState(state),
      setTimer: (fn, ms) => window.setTimeout(fn, ms),
      clearTimer: (handle) => window.clearTimeout(handle as number),
      isBusy: isInteracting,
      whenIdle: (fn) => whenIdle(() => fn()),
    });
    const warm = (): void =>
      whenIdle((hasTime) => {
        if (!disposed && !warmEncoding(getScene().items, () => !isInteracting() && hasTime())) warm();
      });
    const stopDoc = subscribeDoc((change) => {
      if (change === "load") warm();
      else if (!blocked) autosave.change();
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
      if (mod || e.altKey) return;
      const s = useUI.getState();
      if (key === "[" || key === "]") {
        s.set("penSize", stepSize(s.penSize, key === "]" ? 1 : -1));
        return;
      }
      if (e.repeat) return;
      const style = STROKE_STYLES[Number(key) - 1];
      if (/^[1-4]$/.test(key) && style) {
        s.set("penStyle", style);
        return;
      }
      const tool = TOOL_KEYS.get(key);
      if (tool) s.setTool(tool);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      disposed = true;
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
      <PenPopovers />
      <CanvasModal />
      <AccountSheet />
    </div>
  );
}
