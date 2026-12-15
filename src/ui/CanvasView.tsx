import { useEffect, useRef, useSyncExternalStore } from "react";
import { getScene, subscribeDoc } from "../canvas/doc";
import { bindCanvas, type CanvasHandle } from "../canvas/surface";
import { Icon } from "./Icon";
import { useUI } from "./store";
import styles from "./shell.module.css";

const selectedId = (): string | null => {
  const panel = useUI.getState().panel;
  return panel.kind === "properties" ? panel.itemId : null;
};

export function CanvasView() {
  const hostRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLCanvasElement>(null);
  const wetRef = useRef<HTMLCanvasElement>(null);
  const handleRef = useRef<CanvasHandle | null>(null);
  const tool = useUI((s) => s.tool);
  const panel = useUI((s) => s.panel);
  const zoom = useSyncExternalStore(subscribeDoc, () => getScene().viewport.zoom);

  useEffect(() => {
    const host = hostRef.current;
    const paper = paperRef.current;
    const wet = wetRef.current;
    if (!host || !paper || !wet) return;
    const handle = bindCanvas({
      host,
      paper,
      wet,
      getTool: () => useUI.getState().tool,
      getSelectedId: selectedId,
      onSelect: (id) => useUI.getState().dispatchPanel(id ? { type: "select", itemId: id } : { type: "clear" }),
      onRemoved: (itemIds) => useUI.getState().dispatchPanel({ type: "removed", itemIds }),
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

  return (
    <div ref={hostRef} className={styles.canvas} data-tool={tool} data-canvas="">
      <canvas ref={paperRef} data-layer="paper" />
      <canvas ref={wetRef} data-layer="wet" />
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
