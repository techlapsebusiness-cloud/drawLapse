import { useEffect, useRef, type ReactNode } from "react";
import { paintSizeSample } from "../../engine/inkSample";
import { applyStyleToSelection } from "../../engine/selection";
import type { ConnectorRoute } from "../../engine/types";
import { HEADS, ROUTES } from "../radial/tool-options";
import { NIB_SIZES, useUI, type ConnectorEnds } from "../store";
import { SelectionBar } from "../SelectionBar";
import { ArchLibrary } from "./ArchLibrary";
import { panelContext } from "./panelContext";
import { inkColors } from "./tools";
import type { Chrome } from "./useChrome";
import styles from "./chrome.module.css";

function applyColor(hex: string, setColor: (hex: string) => void): void {
  setColor(hex);
  applyStyleToSelection({ color: hex });
}

function applySize(size: number, setNibSize: (size: number) => void): void {
  setNibSize(size);
  applyStyleToSelection({ size });
}

function SizeSample({
  size,
  color,
  label,
  pressed,
  onPick,
}: {
  size: number;
  color: string;
  label: string;
  pressed: boolean;
  onPick: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const paint = () => {
      const w = canvas.clientWidth || 180;
      const h = canvas.clientHeight || 34;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      paintSizeSample(ctx, size, color, w, h);
    };
    paint();
  }, [size, color]);
  return (
    <button
      type="button"
      className={styles.sizeRow}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      onClick={onPick}
    >
      <canvas ref={ref} className={styles.sizeSample} aria-hidden="true" />
    </button>
  );
}

function InkControls({
  color,
  nibSize,
  setColor,
  setNibSize,
  samples,
}: {
  color: string;
  nibSize: number;
  setColor: (hex: string) => void;
  setNibSize: (size: number) => void;
  samples?: boolean;
}) {
  const colors = inkColors();
  return (
    <>
      <p className={styles.label}>{samples ? "Ink" : "Colour"}</p>
      <div className={styles.row} role="group" aria-label="Colors">
        {colors.map((ink) => (
          <button
            key={ink.hex}
            type="button"
            className={styles.swatch}
            style={{ background: ink.hex }}
            aria-label={ink.label}
            aria-pressed={color === ink.hex || (ink.hex === "#f0ece4" && color === "#000000")}
            title={ink.label}
            onClick={() => applyColor(ink.hex === "#f0ece4" ? "#f0ece4" : ink.hex, setColor)}
          />
        ))}
      </div>
      <p className={styles.label}>{samples ? "Size" : "Stroke"}</p>
      {samples ? (
        <div className={styles.sizeList} role="group" aria-label="Stroke width">
          {NIB_SIZES.map((nib) => (
            <SizeSample
              key={nib.size}
              size={nib.size}
              color={color}
              label={nib.label}
              pressed={nibSize === nib.size}
              onPick={() => applySize(nib.size, setNibSize)}
            />
          ))}
        </div>
      ) : (
        <div className={styles.row} role="group" aria-label="Stroke width">
          {NIB_SIZES.map((nib) => (
            <button
              key={nib.size}
              type="button"
              className={styles.nib}
              aria-label={nib.label}
              aria-pressed={nibSize === nib.size}
              title={nib.label}
              onClick={() => applySize(nib.size, setNibSize)}
            >
              <span
                className={styles.nibDot}
                style={{ width: Math.max(4, Math.min(16, nib.size)), height: Math.max(4, Math.min(16, nib.size)) }}
              />
            </button>
          ))}
        </div>
      )}
    </>
  );
}

const ROUTE_LABELS: Record<ConnectorRoute, string> = { straight: "Straight", curve: "Curve", z: "Z" };
const HEAD_LABELS: Record<ConnectorEnds, string> = { none: "None", arrow: "End", both: "Both" };

function ArrowControls() {
  const route = useUI((s) => s.connectorRoute);
  const dashed = useUI((s) => s.connectorDashed);
  const ends = useUI((s) => s.connectorEnds);
  const setRoute = useUI((s) => s.setConnectorRoute);
  const setDashed = useUI((s) => s.setConnectorDashed);
  const setEnds = useUI((s) => s.setConnectorEnds);
  const pickRoute = (next: ConnectorRoute): void => {
    setRoute(next);
    applyStyleToSelection({ route: next });
  };
  const pickDashed = (next: boolean): void => {
    setDashed(next);
    applyStyleToSelection({ dashed: next });
  };
  const pickEnds = (next: ConnectorEnds): void => {
    setEnds(next);
    applyStyleToSelection({
      startArrow: next === "both" ? "arrow" : "none",
      endArrow: next === "none" ? "none" : "arrow",
    });
  };
  return (
    <section className={styles.arrowOptions} aria-label="Arrow">
      <p className={styles.label}>Arrow</p>
      <div className={styles.row} role="group" aria-label="Route">
        {ROUTES.map((value) => (
          <button key={value} type="button" className={styles.seg} aria-pressed={route === value} onClick={() => pickRoute(value)}>
            {ROUTE_LABELS[value]}
          </button>
        ))}
      </div>
      <div className={styles.row} role="group" aria-label="Line">
        <button type="button" className={styles.seg} aria-pressed={!dashed} onClick={() => pickDashed(false)}>
          Solid
        </button>
        <button type="button" className={styles.seg} aria-pressed={dashed} onClick={() => pickDashed(true)}>
          Dashed
        </button>
      </div>
      <div className={styles.row} role="group" aria-label="Heads">
        {HEADS.map((value) => (
          <button key={value} type="button" className={styles.seg} aria-pressed={ends === value} onClick={() => pickEnds(value)}>
            {HEAD_LABELS[value]}
          </button>
        ))}
      </div>
    </section>
  );
}

export function OptionsPanel({ chrome, compactSelect }: { chrome: Chrome; compactSelect: boolean }) {
  const tool = useUI((s) => s.tool);
  const color = useUI((s) => s.color);
  const nibSize = useUI((s) => s.nibSize);
  const eraserMode = useUI((s) => s.eraserMode);
  const setEraserMode = useUI((s) => s.setEraserMode);
  const drawMode = useUI((s) => s.drawMode);
  const stamp = useUI((s) => s.stamp);
  const setColor = useUI((s) => s.setColor);
  const setNibSize = useUI((s) => s.setNibSize);
  const setStamp = useUI((s) => s.setStamp);
  const setTool = useUI((s) => s.setTool);
  const archGroupFilter = useUI((s) => s.archGroupFilter);
  const context = panelContext(tool, drawMode);

  const pen = <InkControls color={color} nibSize={nibSize} setColor={setColor} setNibSize={setNibSize} samples />;

  const library = (
    <ArchLibrary
      chrome={chrome}
      color={color}
      tool={tool}
      stamp={stamp}
      archGroupFilter={archGroupFilter}
      setStamp={setStamp}
      setTool={setTool}
    />
  );

  let body: ReactNode = null;
  switch (context.kind) {
    case "archLibrary":
      body = library;
      break;
    case "arrow":
      body = (
        <>
          <ArrowControls />
          {library}
        </>
      );
      break;
    case "pencil":
      body = (
        <>
          <p className={styles.label}>Annotate</p>
          {pen}
        </>
      );
      break;
    case "eraser":
      body = (
        <>
          <p className={styles.label}>Eraser</p>
          <div className={styles.row} role="group" aria-label="Eraser mode">
            <button type="button" className={styles.seg} aria-pressed={eraserMode === "object"} onClick={() => setEraserMode("object")}>
              Object
            </button>
            <button type="button" className={styles.seg} aria-pressed={eraserMode === "part"} onClick={() => setEraserMode("part")}>
              Part
            </button>
          </div>
          <p className={styles.hintText}>
            {eraserMode === "part" ? "Splits a stroke where you drag." : "Removes whole marks, shapes, and arrows."}
          </p>
        </>
      );
      break;
    default: {
      const unreachable: never = context;
      body = unreachable;
    }
  }

  return (
    <>
      <div id="ink-start" />

      <div data-panel-context={context.kind}>{body}</div>

      {compactSelect ? <SelectionBar floating={false} /> : null}
    </>
  );
}
