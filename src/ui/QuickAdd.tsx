import { useSyncExternalStore, type RefObject } from "react";
import { BASIC_SHAPES } from "../canvas/catalog";
import { toScreen, worldPt } from "../canvas/coords";
import { getScene, subscribeDoc } from "../canvas/doc";
import { getQuickAdd, subscribeQuickAdd } from "../canvas/quickAdd";
import { Icon } from "./Icon";
import styles from "./shell.module.css";

const PANEL_W = 220;
const PANEL_H = 248;

/** The shape grid that follows a port dropped on empty canvas. */
export function QuickAdd({
  host,
  onPlace,
  onCancel,
}: {
  host: RefObject<HTMLDivElement | null>;
  onPlace: (shapeId: string) => void;
  onCancel: () => void;
}) {
  const quick = useSyncExternalStore(subscribeQuickAdd, getQuickAdd);
  const viewport = useSyncExternalStore(subscribeDoc, () => getScene().viewport);
  if (!quick) return null;
  const screen = toScreen(worldPt(quick.x, quick.y), viewport);
  const box = host.current?.getBoundingClientRect();
  const pad = 12;
  const maxLeft = Math.max(pad, (box?.width ?? PANEL_W + pad * 2) - PANEL_W - pad);
  const maxTop = Math.max(pad, (box?.height ?? PANEL_H + pad * 2) - PANEL_H - pad);
  const left = Math.min(Math.max(pad, screen.x + pad), maxLeft);
  const top = Math.min(Math.max(pad, screen.y + pad), maxTop);
  return (
    <div className={styles.quickCatch} data-quick-add="" onPointerDown={onCancel}>
      <div
        className={styles.quick}
        role="dialog"
        aria-label="Add shape"
        style={{ left, top }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        {BASIC_SHAPES.map((shape) => (
          <button key={shape.id} type="button" className={styles.quickTile} aria-label={shape.title} onClick={() => onPlace(shape.id)}>
            {shape.icon ? <Icon name={shape.icon} /> : <span className={styles.quickPlain} />}
            <span>{shape.title}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
