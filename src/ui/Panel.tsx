import { useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from "react";
import { ICONS, type IconName } from "../assets/icons/icons";
import { KIND_LABEL, KIND_ORDER, chipsFor, type Placeable } from "../canvas/catalog";
import { getScene, subscribeDoc } from "../canvas/doc";
import { placeChip, worldOnCanvas } from "../canvas/place";
import type { Kind, Stroke } from "../canvas/scene";
import { reduceChipGesture, type ChipGesture, type ChipGestureEffect } from "./chipGesture";
import { Icon } from "./Icon";
import type { PanelContext } from "./panel";
import { STYLE_LABEL } from "./settings";
import { useUI } from "./store";
import { useMaxWidth } from "./useNarrow";
import styles from "./shell.module.css";

function useItem(id: string): Stroke | undefined {
  return useSyncExternalStore(subscribeDoc, () => {
    const item = getScene().items.find((entry) => entry.id === id);
    return item?.type === "stroke" ? item : undefined;
  });
}

function Properties({ itemId }: { itemId: string }) {
  const item = useItem(itemId);
  if (!item) return null;
  return (
    <dl className={styles.props}>
      <dt>Type</dt>
      <dd>Stroke</dd>
      <dt>Color</dt>
      <dd>
        <span className={styles.swatch} style={{ background: item.color }} />
        {item.color}
      </dd>
      <dt>Width</dt>
      <dd>{item.size.toFixed(2)}</dd>
      <dt>Style</dt>
      <dd>{STYLE_LABEL[item.style]}</dd>
      <dt>Opacity</dt>
      <dd>{Math.round(item.opacity * 100)} %</dd>
      <dt>Points</dt>
      <dd>{item.pts.length}</dd>
      <dt>Drawn in</dt>
      <dd>{Math.round(item.t1 - item.t0)} ms</dd>
    </dl>
  );
}

function knownIcon(icon: string | null): IconName | null {
  if (icon && Object.prototype.hasOwnProperty.call(ICONS, icon)) return icon as IconName;
  return null;
}

function Library({ group }: { group: Kind }) {
  const armed = useUI((s) => s.armed);
  const narrow = useMaxWidth(599);
  const gesture = useRef<ChipGesture | null>(null);
  const chip = useRef<Placeable | null>(null);
  const [ghost, setGhost] = useState<{ title: string; x: number; y: number } | null>(null);

  const apply = (effects: ChipGestureEffect[]): void => {
    for (const effect of effects) {
      const current = chip.current;
      if (effect.kind === "tap" && current) {
        const armedNow = useUI.getState().armed;
        useUI.getState().arm(armedNow?.id === current.id ? null : current);
      } else if (effect.kind === "drag-start" && current) {
        useUI.getState().arm(null);
        setGhost({ title: current.title, x: effect.x, y: effect.y });
      } else if (effect.kind === "drag-move") {
        setGhost((prev) => (prev ? { ...prev, x: effect.x, y: effect.y } : prev));
      } else if (effect.kind === "drag-end") {
        setGhost(null);
        const host = document.querySelector<HTMLElement>("[data-canvas]");
        if (current && host) {
          const world = worldOnCanvas(effect.x, effect.y, host);
          if (world) placeChip(current, world.x, world.y);
        }
      }
    }
  };

  const down = (item: Placeable) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* a pointer that is already gone cannot be captured */
    }
    chip.current = item;
    const result = reduceChipGesture(gesture.current, {
      type: "down",
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      t: event.timeStamp,
    });
    gesture.current = result.state;
    apply(result.effects);
  };

  const move = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    const result = reduceChipGesture(gesture.current, {
      type: "move",
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      t: event.timeStamp,
      coarse: event.pointerType === "touch",
    });
    gesture.current = result.state;
    apply(result.effects);
  };

  const up = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    const result = reduceChipGesture(gesture.current, {
      type: "up",
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    });
    gesture.current = result.state;
    apply(result.effects);
  };

  const cancel = (): void => {
    gesture.current = null;
    setGhost(null);
  };

  return (
    <div className={styles.library}>
      {narrow ? (
        <div className={styles.kindRow} role="group" aria-label="Kinds">
          {KIND_ORDER.map((kind) => (
            <button
              key={kind}
              type="button"
              className={styles.kindPick}
              aria-pressed={kind === group}
              aria-label={KIND_LABEL[kind]}
              onClick={() => {
                if (kind !== group) useUI.getState().dispatchPanel({ type: "library", group: kind });
              }}
            >
              <span className={styles.kindSwatch} style={{ background: `var(--c-${kind})` }} />
            </button>
          ))}
        </div>
      ) : null}
      {chipsFor(group).map((item) => {
        const icon = knownIcon(item.icon);
        return (
          <button
            key={item.id}
            type="button"
            className={styles.libraryChip}
            data-chip=""
            aria-pressed={armed?.id === item.id}
            aria-label={item.title}
            onPointerDown={down(item)}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={cancel}
          >
            <span className={styles.kindSwatch} style={{ background: `var(--c-${item.kind})` }} />
            {icon ? <Icon name={icon} /> : <span className={styles.quickPlain} />}
            <span>{item.title}</span>
          </button>
        );
      })}
      {ghost ? (
        <div className={styles.ghost} style={{ left: ghost.x + 12, top: ghost.y + 12 }}>
          {ghost.title}
        </div>
      ) : null}
    </div>
  );
}

function panelTitle(context: Exclude<PanelContext, { kind: "none" }>): string {
  if (context.kind === "properties") return "Properties";
  return KIND_LABEL[context.group];
}

/** Renders exactly one context, chosen by the panel state machine. */
export function PanelBody({ context }: { context: PanelContext }) {
  switch (context.kind) {
    case "none":
      return null;
    case "properties":
      return <Properties itemId={context.itemId} />;
    case "library":
      return <Library group={context.group} />;
  }
}

export function Panel() {
  const context = useUI((s) => s.panel);
  const dispatch = useUI((s) => s.dispatchPanel);
  if (context.kind === "none") return null;
  return (
    <aside className={styles.panel} aria-label={panelTitle(context)} data-context={context.kind}>
      <div className={styles.panelHead}>
        <h2 className={styles.panelTitle}>{panelTitle(context)}</h2>
        <button type="button" className={styles.btn} aria-label="Close panel" onClick={() => dispatch({ type: "clear" })}>
          <Icon name="close" />
        </button>
      </div>
      <PanelBody context={context} />
    </aside>
  );
}
