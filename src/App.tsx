import { useEffect } from "react";
import { createAutosave } from "./canvas/autosave";
import { getScene, isInteracting, loadDoc, subscribeDoc } from "./canvas/doc";
import { redo, undo } from "./canvas/history";
import { ensureCanvas, saveCanvas, saveThumb, setOpenCanvas } from "./canvas/persist";
import { renderBounds } from "./canvas/export";
import { emptyScene, SceneVersionError, STROKE_STYLES, warmEncoding } from "./canvas/scene";
import { AccountSheet } from "./ui/AccountSheet";
import { CanvasModal } from "./ui/CanvasModal";
import { CanvasView } from "./ui/CanvasView";
import { Panel } from "./ui/Panel";
import { PenPopovers } from "./ui/PenPopovers";
import { Rail } from "./ui/Rail";
import { stepSize } from "./ui/settings";
import { toggleConnector } from "./ui/connectorKey";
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
    let canvasId = "";
    let thumbToken = 0;
    const queueThumb = (): void => {
      const token = ++thumbToken;
      const id = canvasId;
      window.setTimeout(() => {
        if (disposed || token !== thumbToken || !id) return;
        whenIdle(() => {
          if (disposed || token !== thumbToken) return;
          try {
            const ui = useUI.getState();
            const canvas = renderBounds(getScene(), {
              maxDim: 400,
              theme: ui.theme,
              pattern: ui.bgPattern,
              gap: ui.bgGap,
              contrast: ui.bgContrast,
            });
            if (!canvas) return;
            const store = (blob: Blob | null): void => {
              if (blob) void saveThumb(id, blob);
            };
            canvas.toBlob((blob) => {
              if (blob) store(blob);
              else canvas.toBlob(store, "image/png");
            }, "image/webp", 0.8);
          } catch {
            /* the picture follows the save; it must not fail it */
          }
        });
      }, 50);
    };
    const autosave = createAutosave({
      save: async () => {
        if (!canvasId) return;
        await saveCanvas(canvasId, getScene());
        queueThumb();
      },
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
    const preferred = location.pathname.match(/^\/canvas\/([A-Za-z0-9]+)$/)?.[1] ?? null;
    ensureCanvas(preferred)
      .then(({ id, scene }) => {
        if (disposed) return;
        canvasId = id;
        setOpenCanvas(id);
        if (location.pathname !== `/canvas/${id}`) history.replaceState(null, "", `/canvas/${id}`);
        loadDoc(scene);
      })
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
      if (key === "l") toggleConnector();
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
