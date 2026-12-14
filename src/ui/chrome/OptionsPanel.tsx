import { useEffect, useRef, type ReactNode } from "react";
import { paintSizeSample } from "../../engine/inkSample";
import { applyStyleToSelection } from "../../engine/selection";
import { TEXT_SIZE_PRESETS } from "../../engine/text";
import type { ConnectorRoute, TextAlign, TextList, TextStyle } from "../../engine/types";
import { NIB_SIZES, STAMPS, useUI } from "../store";
import { SelectionBar } from "../SelectionBar";
import { EndsIcon, RouteIcon, StrokeIcon } from "../icons";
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

export function OptionsPanel({ chrome, compactSelect }: { chrome: Chrome; compactSelect: boolean }) {
  const tool = useUI((s) => s.tool);
  const color = useUI((s) => s.color);
  const nibSize = useUI((s) => s.nibSize);
  const fill = useUI((s) => s.fill);
  const eraserMode = useUI((s) => s.eraserMode);
  const setEraserMode = useUI((s) => s.setEraserMode);
  const drawMode = useUI((s) => s.drawMode);
  const stamp = useUI((s) => s.stamp);
  const pendingImage = useUI((s) => s.pendingImage);
  const connectorRoute = useUI((s) => s.connectorRoute);
  const connectorDashed = useUI((s) => s.connectorDashed);
  const connectorEnds = useUI((s) => s.connectorEnds);
  const setColor = useUI((s) => s.setColor);
  const setNibSize = useUI((s) => s.setNibSize);
  const setFill = useUI((s) => s.setFill);
  const setStamp = useUI((s) => s.setStamp);
  const setTool = useUI((s) => s.setTool);
  const setDrawMode = useUI((s) => s.setDrawMode);
  const setConnectorRoute = useUI((s) => s.setConnectorRoute);
  const setConnectorDashed = useUI((s) => s.setConnectorDashed);
  const setConnectorEnds = useUI((s) => s.setConnectorEnds);
  const archGroupFilter = useUI((s) => s.archGroupFilter);
  const context = panelContext(tool, drawMode);

  const applyText = (patch: TextStyle): void => {
    applyStyleToSelection({ textStyle: patch });
  };

  const ink = <InkControls color={color} nibSize={nibSize} setColor={setColor} setNibSize={setNibSize} />;
  const pen = <InkControls color={color} nibSize={nibSize} setColor={setColor} setNibSize={setNibSize} samples />;

  let body: ReactNode = null;
  switch (context.kind) {
    case "archLibrary":
      body = (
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
      break;
    case "pencil":
      body = pen;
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
    case "arrow":
      body = (
        <>
          {ink}
          <p className={styles.label}>Route</p>
          <div className={styles.row} role="group" aria-label="Route">
            {(["straight", "curve", "z"] as const).map((route: ConnectorRoute) => (
              <button
                key={route}
                type="button"
                className={styles.seg}
                aria-pressed={connectorRoute === route}
                title={route}
                onClick={() => {
                  setConnectorRoute(route);
                  applyStyleToSelection({ route });
                }}
              >
                <RouteIcon route={route} />
              </button>
            ))}
          </div>
          <p className={styles.label}>Dash</p>
          <div className={styles.row} role="group" aria-label="Line">
            <button
              type="button"
              className={styles.seg}
              aria-pressed={!connectorDashed}
              onClick={() => {
                setConnectorDashed(false);
                applyStyleToSelection({ dashed: false });
              }}
            >
              <StrokeIcon dashed={false} />
            </button>
            <button
              type="button"
              className={styles.seg}
              aria-pressed={connectorDashed}
              onClick={() => {
                setConnectorDashed(true);
                applyStyleToSelection({ dashed: true });
              }}
            >
              <StrokeIcon dashed />
            </button>
          </div>
          <p className={styles.label}>Heads</p>
          <div className={styles.row} role="group" aria-label="Heads">
            {(["none", "arrow", "both"] as const).map((ends) => (
              <button
                key={ends}
                type="button"
                className={styles.seg}
                aria-pressed={connectorEnds === ends}
                onClick={() => {
                  setConnectorEnds(ends);
                  applyStyleToSelection({
                    startArrow: ends === "both" ? "arrow" : "none",
                    endArrow: ends === "none" ? "none" : "arrow",
                  });
                }}
              >
                <EndsIcon ends={ends} />
              </button>
            ))}
          </div>
        </>
      );
      break;
    case "text":
      body = (
        <>
          {ink}
          <p className={styles.label}>Size</p>
          <div className={styles.row} role="group" aria-label="Text size">
            {TEXT_SIZE_PRESETS.map((preset) => (
              <button
                key={preset.size}
                type="button"
                className={styles.seg}
                onClick={() => applyText({ fontSize: preset.size })}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <p className={styles.label}>Emphasis</p>
          <div className={styles.row} role="group" aria-label="Emphasis">
            <button type="button" className={styles.seg} onClick={() => applyText({ bold: true })}>
              B
            </button>
            <button type="button" className={styles.seg} onClick={() => applyText({ italic: true })}>
              I
            </button>
            <button type="button" className={styles.seg} onClick={() => applyText({ underline: true })}>
              U
            </button>
          </div>
          <p className={styles.label}>Align</p>
          <div className={styles.row} role="group" aria-label="Align">
            {(["left", "center", "right"] as const).map((align: TextAlign) => (
              <button key={align} type="button" className={styles.seg} onClick={() => applyText({ align })}>
                {align}
              </button>
            ))}
          </div>
          <p className={styles.label}>List</p>
          <div className={styles.row} role="group" aria-label="List">
            {(["none", "bullet", "number"] as const).map((list: TextList) => (
              <button key={list} type="button" className={styles.seg} onClick={() => applyText({ list })}>
                {list}
              </button>
            ))}
          </div>
        </>
      );
      break;
    case "shape":
      body = (
        <>
          {ink}
          <p className={styles.label}>Fill</p>
          <div className={styles.row} role="group" aria-label="Fill">
            <button
              type="button"
              className={styles.seg}
              aria-pressed={fill === "none"}
              onClick={() => {
                setFill("none");
                applyStyleToSelection({ fill: "none" });
              }}
            >
              None
            </button>
            <button
              type="button"
              className={styles.seg}
              aria-pressed={fill === "tint"}
              onClick={() => {
                setFill("tint");
                applyStyleToSelection({ fill: "tint" });
              }}
            >
              Tint
            </button>
            <button
              type="button"
              className={styles.seg}
              aria-pressed={fill === "solid"}
              onClick={() => {
                setFill("solid");
                applyStyleToSelection({ fill: "solid" });
              }}
            >
              Solid
            </button>
          </div>
        </>
      );
      break;
    case "stamp":
      body = (
        <>
          <p className={styles.label}>Stamp</p>
          <div className={styles.row} role="group" aria-label="Stamp">
            {STAMPS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={styles.seg}
                aria-pressed={stamp === item.id}
                onClick={() => {
                  setStamp(item.id);
                  applyStyleToSelection({ stamp: item.id });
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        </>
      );
      break;
    case "laser":
      body = <p className={styles.hintText}>Hold and drag — the red trail fades, nothing is saved</p>;
      break;
    case "image":
      body = (
        <p className={styles.hintText}>
          {pendingImage ? "Click or drag on the canvas to place it" : "Choose a photo or diagram"}
        </p>
      );
      break;
    case "hand":
    case "select":
      body = null;
      break;
    default: {
      const unreachable: never = context;
      body = unreachable;
    }
  }

  return (
    <>
      <div className={styles.mode} role="group" aria-label="Draw mode">
        <button
          type="button"
          className={styles.modeBtn}
          aria-pressed={drawMode === "sketch"}
          onClick={() => setDrawMode("sketch")}
        >
          Sketch
        </button>
        <button
          type="button"
          className={styles.modeBtn}
          aria-pressed={drawMode === "arch"}
          onClick={() => setDrawMode("arch")}
        >
          Arch
        </button>
      </div>

      <div id="ink-start" />

      <div data-panel-context={context.kind}>{body}</div>

      {compactSelect ? <SelectionBar floating={false} /> : null}
    </>
  );
}
