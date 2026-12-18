import { useSyncExternalStore } from "react";
import { getScene, subscribeDoc } from "../canvas/doc";
import type { Stroke } from "../canvas/scene";
import { Icon } from "./Icon";
import type { PanelContext } from "./panel";
import { STYLE_LABEL } from "./settings";
import { useUI } from "./store";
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

const TITLES: Record<Exclude<PanelContext["kind"], "none">, string> = { properties: "Properties" };

/** Renders exactly one context, chosen by the panel state machine. */
export function PanelBody({ context }: { context: PanelContext }) {
  switch (context.kind) {
    case "none":
      return null;
    case "properties":
      return <Properties itemId={context.itemId} />;
  }
}

export function Panel() {
  const context = useUI((s) => s.panel);
  const dispatch = useUI((s) => s.dispatchPanel);
  if (context.kind === "none") return null;
  return (
    <aside className={styles.panel} aria-label={TITLES[context.kind]} data-context={context.kind}>
      <div className={styles.panelHead}>
        <h2 className={styles.panelTitle}>{TITLES[context.kind]}</h2>
        <button type="button" className={styles.btn} aria-label="Close panel" onClick={() => dispatch({ type: "clear" })}>
          <Icon name="close" />
        </button>
      </div>
      <PanelBody context={context} />
    </aside>
  );
}
