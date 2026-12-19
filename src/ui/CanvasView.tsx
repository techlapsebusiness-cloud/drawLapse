import { useEffect, useRef, useSyncExternalStore } from "react";
import { backgroundFor, type BgStyle } from "../canvas/background";
import { getScene, subscribeDoc } from "../canvas/doc";
import { THEME_INK } from "./settings";
import { setInkSwap } from "../canvas/render";
import { bindCanvas, type CanvasHandle } from "../canvas/surface";
import { isReadOnlyCanvas, subscribeReadOnly } from "../canvas/readOnly";
import { Icon } from "./Icon";
import { DiagramBar } from "./DiagramBar";
import { NodeEditor } from "./NodeEditor";
import { QuickAdd } from "./QuickAdd";
import { useUI } from "./store";
import styles from "./shell.module.css";

const selectedId = (): string | null => {
  const panel = useUI.getState().panel;
  return panel.kind === "properties" ? panel.itemId : null;
};

export function CanvasView() {
  const hostRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const wetRef = useRef<HTMLCanvasElement>(null);
  const handleRef = useRef<CanvasHandle | null>(null);
  const tool = useUI((s) => s.tool);
  const panel = useUI((s) => s.panel);
  const theme = useUI((s) => s.theme);
  const zoom = useSyncExternalStore(subscribeDoc, () => getScene().viewport.zoom);
  const readOnly = useSyncExternalStore(subscribeReadOnly, isReadOnlyCanvas);

  useEffect(() => {
    const host = hostRef.current;
    const paper = paperRef.current;
    const live = liveRef.current;
    const wet = wetRef.current;
    if (!host || !paper || !live || !wet) return;
    const handle = bindCanvas({
      host,
      paper,
      live,
      wet,
      getTool: () => useUI.getState().tool,
      getSelectedId: selectedId,
      getPen: () => {
        const s = useUI.getState();
        return { color: s.penColor, px: s.penSize, style: s.penStyle, opacity: s.penOpacity };
      },
      getFingerDraws: () => useUI.getState().fingerDraws === "on",
      getArmed: () => useUI.getState().armed,
      clearArmed: () => useUI.getState().arm(null),
      onSelect: (id) => useUI.getState().dispatchPanel(id ? { type: "select", itemId: id } : { type: "stroke" }),
      onRemoved: (itemIds) => useUI.getState().dispatchPanel({ type: "removed", itemIds }),
      getReadOnly: isReadOnlyCanvas,
    });
    handleRef.current = handle;
    return () => {
      handle.dispose();
      handleRef.current = null;
    };
  }, []);

  useEffect(() => {
    handleRef.current?.repaint();
  }, [panel]);

  useEffect(() => {
    const other = theme === "night" ? "paper" : "night";
    setInkSwap(new Map([[THEME_INK[other], THEME_INK[theme]]]));
    handleRef.current?.repaint();
  }, [theme]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let last: BgStyle | null = null;
    const apply = (): void => {
      const s = useUI.getState();
      const bg = backgroundFor(s.bgPattern, s.bgGap, s.bgContrast, THEME_INK[s.theme], getScene().viewport);
      if (last && bg.image === last.image && bg.size === last.size && bg.position === last.position) return;
      if (bg.image !== last?.image) host.style.backgroundImage = bg.image;
      host.style.backgroundSize = bg.size;
      host.style.backgroundPosition = bg.position;
      last = bg;
    };
    apply();
    const stopDoc = subscribeDoc(apply);
    const stopUI = useUI.subscribe(apply);
    return () => {
      stopDoc();
      stopUI();
    };
  }, []);

  return (
    <div ref={hostRef} className={styles.canvas} data-tool={tool} data-canvas="" tabIndex={-1}>
      <canvas ref={paperRef} data-layer="paper" />
      <canvas ref={liveRef} data-layer="live" />
      <canvas ref={wetRef} data-layer="wet" />
      {readOnly ? null : <DiagramBar />}
      {readOnly ? null : <NodeEditor />}
      {readOnly ? null : <QuickAdd host={hostRef} onPlace={(id) => handleRef.current?.placeQuickAdd(id)} onCancel={() => handleRef.current?.cancelQuickAdd()} />}
      <div className={styles.zoom}>
        <button type="button" className={styles.btn} aria-label="Zoom out" onClick={() => handleRef.current?.zoomStep(-1)}>
          <Icon name="zoomOut" />
        </button>
        <button type="button" className={`${styles.btn} ${styles.zoomValue}`} aria-label="Reset zoom to 100%" onClick={() => handleRef.current?.zoomReset()}>
          {Math.round(zoom * 100)}%
        </button>
        <button type="button" className={styles.btn} aria-label="Zoom in" onClick={() => handleRef.current?.zoomStep(1)}>
          <Icon name="zoomIn" />
        </button>
      </div>
    </div>
  );
}
