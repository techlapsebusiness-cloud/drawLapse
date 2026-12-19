import { useLayoutEffect, useRef, useState } from "react";
import { toScreen, worldPt } from "../canvas/coords";
import { setNodeIcon, setNodeKind } from "../canvas/diagramAct";
import { getScene } from "../canvas/doc";
import { pickerIcons } from "../canvas/pickerIcons";
import { KIND_LABEL, KIND_ORDER } from "../canvas/catalog";
import { NODE_W, type Kind, type Node } from "../canvas/scene";
import { Icon } from "./Icon";
import { closePicker, setPickerEl } from "./floatGuard";
import styles from "./shell.module.css";

const GAP = 8;

/** Icon grid or kind swatches for the selected node. */
export function DiagramPicker({ which, node }: { which: "icon" | "kind"; node: Node }) {
  const box = useRef<HTMLDivElement>(null);
  const [nudge, setNudge] = useState({ x: 0, y: 0 });
  const viewport = getScene().viewport;
  const anchor = toScreen(worldPt(node.x + NODE_W, node.y), viewport);
  const left = anchor.x + GAP + nudge.x;
  const top = anchor.y + nudge.y;

  useLayoutEffect(() => {
    setPickerEl(box.current);
    return () => setPickerEl(null);
  });

  useLayoutEffect(() => {
    const el = box.current;
    const host = el?.offsetParent instanceof HTMLElement ? el.offsetParent : null;
    if (!el || !host) return;
    const bounds = el.getBoundingClientRect();
    const frame = host.getBoundingClientRect();
    let x = nudge.x;
    let y = nudge.y;
    if (bounds.left < frame.left + GAP) x += frame.left + GAP - bounds.left;
    else if (bounds.right > frame.right - GAP) x += frame.right - GAP - bounds.right;
    if (bounds.top < frame.top + GAP) y += frame.top + GAP - bounds.top;
    else if (bounds.bottom > frame.bottom - GAP) y += frame.bottom - GAP - bounds.bottom;
    if (x !== nudge.x || y !== nudge.y) setNudge({ x, y });
  }, [anchor.x, anchor.y, nudge.x, nudge.y, which]);

  return (
    <div
      ref={box}
      className={styles.diagramPicker}
      style={{ left, top }}
      role="dialog"
      aria-label={which === "icon" ? "Icon" : "Kind"}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {which === "icon" ? (
        <div className={styles.iconGrid}>
          {pickerIcons().map((icon) => (
            <button
              key={icon ?? "none"}
              type="button"
              className={styles.iconCell}
              aria-label={icon ?? "none"}
              aria-pressed={node.icon === icon}
              onClick={() => {
                setNodeIcon(icon);
                closePicker();
              }}
            >
              {icon ? <Icon name={icon} /> : <span className={styles.iconNone}>none</span>}
            </button>
          ))}
        </div>
      ) : (
        <div className={styles.kindRow}>
          {KIND_ORDER.map((kind: Kind) => (
            <button
              key={kind}
              type="button"
              className={styles.kindPick}
              aria-label={KIND_LABEL[kind]}
              aria-pressed={node.kind === kind}
              onClick={() => {
                setNodeKind(kind);
                closePicker();
              }}
            >
              <span className={styles.kindSwatch} style={{ background: `var(--c-${kind})` }} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
