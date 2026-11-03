import { applyStyleToSelection } from "../../engine/selection";
import { INK_LINE_LABELS, INK_LINE_STYLES } from "../../engine/inkStyle";
import { PAPER_THEME_LIST } from "../../engine/theme";
import { TEXT_SIZE_PRESETS } from "../../engine/text";
import type { ConnectorRoute, InkLineStyle, TextAlign, TextList, TextStyle } from "../../engine/types";
import { ARCH_STAMP_GROUPS, NIB_SIZES, SMOOTHNESS_LEVELS, STAMPS, isShapeGroupTool, useUI } from "../store";
import { SelectionBar } from "../SelectionBar";
import { EndsIcon, LineStyleIcon, RouteIcon, StrokeIcon } from "../icons";
import { ArchGlyph } from "./ArchGlyph";
import { inkColors, toolHasInk } from "./tools";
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

function applyLineStyle(style: InkLineStyle, setLineStyle: (style: InkLineStyle) => void): void {
  setLineStyle(style);
  applyStyleToSelection({ lineStyle: style });
}

export function OptionsPanel({ chrome, compactSelect }: { chrome: Chrome; compactSelect: boolean }) {
  const tool = useUI((s) => s.tool);
  const color = useUI((s) => s.color);
  const nibSize = useUI((s) => s.nibSize);
  const smoothness = useUI((s) => s.smoothness);
  const lineStyle = useUI((s) => s.lineStyle);
  const fill = useUI((s) => s.fill);
  const recognizeStrokes = useUI((s) => s.recognizeStrokes);
  const setRecognizeStrokes = useUI((s) => s.setRecognizeStrokes);
  const highlighter = useUI((s) => s.highlighter);
  const setHighlighter = useUI((s) => s.setHighlighter);
  const eraserMode = useUI((s) => s.eraserMode);
  const setEraserMode = useUI((s) => s.setEraserMode);
  const paperTheme = useUI((s) => s.paperTheme);
  const setPaperTheme = useUI((s) => s.setPaperTheme);
  const drawMode = useUI((s) => s.drawMode);
  const stamp = useUI((s) => s.stamp);
  const pendingImage = useUI((s) => s.pendingImage);
  const connectorRoute = useUI((s) => s.connectorRoute);
  const connectorDashed = useUI((s) => s.connectorDashed);
  const connectorEnds = useUI((s) => s.connectorEnds);
  const setColor = useUI((s) => s.setColor);
  const setNibSize = useUI((s) => s.setNibSize);
  const setSmoothness = useUI((s) => s.setSmoothness);
  const setLineStyle = useUI((s) => s.setLineStyle);
  const setFill = useUI((s) => s.setFill);
  const setStamp = useUI((s) => s.setStamp);
  const setTool = useUI((s) => s.setTool);
  const setDrawMode = useUI((s) => s.setDrawMode);
  const setConnectorRoute = useUI((s) => s.setConnectorRoute);
  const setConnectorDashed = useUI((s) => s.setConnectorDashed);
  const setConnectorEnds = useUI((s) => s.setConnectorEnds);
  const archGroupFilter = useUI((s) => s.archGroupFilter);
  const colors = inkColors();
  const showPen = tool === "pen";
  const showArrow = tool === "arrow";
  const showText = tool === "text";
  const showShape = isShapeGroupTool(tool) && tool !== "stamp";
  const showStamp = tool === "stamp" && drawMode !== "arch";
  const showInk = toolHasInk(tool) || showPen || showArrow || showText || showShape;

  const applyText = (patch: TextStyle): void => {
    applyStyleToSelection({ textStyle: patch });
  };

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

      {showInk ? (
        <>
          <p className={styles.label}>Colour</p>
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
          <p className={styles.label}>Stroke</p>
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
        </>
      ) : null}

      {showPen ? (
        <>
          <p className={styles.label}>Line</p>
          <div className={styles.row} role="group" aria-label="Line style">
            {INK_LINE_STYLES.map((style) => (
              <button
                key={style}
                type="button"
                className={styles.nib}
                aria-label={INK_LINE_LABELS[style]}
                aria-pressed={lineStyle === style}
                title={INK_LINE_LABELS[style]}
                onClick={() => applyLineStyle(style, setLineStyle)}
              >
                <LineStyleIcon style={style} />
              </button>
            ))}
          </div>
          <p className={styles.label}>Smoothness</p>
          <div className={styles.row} role="group" aria-label="Smoothness">
            {SMOOTHNESS_LEVELS.map((level) => (
              <button
                key={level.value}
                type="button"
                className={styles.seg}
                aria-pressed={smoothness === level.value}
                title={level.label}
                onClick={() => setSmoothness(level.value)}
              >
                {level.short}
              </button>
            ))}
          </div>
          <p className={styles.label}>Shapes from ink</p>
          <div className={styles.row} role="group" aria-label="Shapes from ink">
            <button
              type="button"
              className={styles.seg}
              aria-pressed={!recognizeStrokes}
              onClick={() => setRecognizeStrokes(false)}
            >
              Off
            </button>
            <button
              type="button"
              className={styles.seg}
              aria-pressed={recognizeStrokes}
              onClick={() => setRecognizeStrokes(true)}
            >
              On
            </button>
          </div>
          <p className={styles.hintText}>
            {recognizeStrokes
              ? "Closed loops become shapes; strokes between shapes become connectors."
              : "Draw freely — ink is not turned into shapes"}
          </p>
          <p className={styles.label}>Highlighter</p>
          <div className={styles.row} role="group" aria-label="Highlighter">
            <button type="button" className={styles.seg} aria-pressed={!highlighter} onClick={() => setHighlighter(false)}>
              Pen
            </button>
            <button type="button" className={styles.seg} aria-pressed={highlighter} onClick={() => setHighlighter(true)}>
              Marker
            </button>
          </div>
        </>
      ) : null}

      {tool === "eraser" ? (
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
      ) : null}

      {showArrow ? (
        <>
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
      ) : null}

      {showText ? (
        <>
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
      ) : null}

      {showShape ? (
        <>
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
      ) : null}

      {showStamp ? (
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
      ) : null}

      {tool === "laser" ? (
        <p className={styles.hintText}>Hold and drag — the red trail fades, nothing is saved</p>
      ) : null}
      {tool === "image" ? (
        <p className={styles.hintText}>
          {pendingImage ? "Click or drag on the canvas to place it" : "Choose a photo or diagram"}
        </p>
      ) : null}

      {drawMode === "arch" ? (
        <>
          <p className={styles.hintText}>Click a component, then click once to place it.</p>
          {(archGroupFilter
            ? ARCH_STAMP_GROUPS.filter((group) => group.id === archGroupFilter)
            : ARCH_STAMP_GROUPS
          ).map((group) => (
            <div key={group.id} className={styles.group}>
              <h3>{group.label}</h3>
              <div className={styles.stampGrid} data-cols={chrome.xl ? "3" : "2"} role="group" aria-label={group.label}>
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={styles.stamp}
                    aria-pressed={tool === "stamp" && stamp === item.id}
                    aria-label={item.label}
                    onClick={() => {
                      setStamp(item.id);
                      setTool("stamp");
                      applyStyleToSelection({ stamp: item.id });
                    }}
                  >
                    <ArchGlyph kind={item.id} color={color} />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </>
      ) : null}

      <p className={styles.label}>Paper</p>
      <div className={styles.row} role="group" aria-label="Paper theme">
        {PAPER_THEME_LIST.map((theme) => (
          <button
            key={theme.id}
            type="button"
            className={styles.seg}
            aria-pressed={paperTheme === theme.id}
            onClick={() => setPaperTheme(theme.id)}
          >
            {theme.label}
          </button>
        ))}
      </div>

      {compactSelect ? <SelectionBar floating={false} /> : null}
    </>
  );
}
