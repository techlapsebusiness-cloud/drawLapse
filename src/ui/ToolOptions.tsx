import { useSyncExternalStore } from "react";
import { applyStyleToSelection, selectedConnectors, selectedShapes } from "../engine/selection";
import { getSelectionEpoch, subscribeSelection } from "../engine/scene";
import type { Tool } from "../engine/types";
import { INK_COLORS, NIB_SIZES, SMOOTHNESS_LEVELS, STAMPS, useUI } from "./store";
import styles from "./Toolbar.module.css";

function inspectSelection() {
  const shapes = selectedShapes();
  const connectors = selectedConnectors();
  return {
    hasStamp: shapes.some((s) => s.kind === "stamp"),
    hasArrow: shapes.some((s) => s.kind === "arrow") || connectors.length > 0,
  };
}

function showFillForTool(tool: Tool): boolean {
  return (
    tool === "circle" ||
    tool === "rect" ||
    tool === "triangle" ||
    tool === "diamond" ||
    tool === "cylinder" ||
    tool === "stamp"
  );
}

function inkColors() {
  return INK_COLORS.map((ink) => (ink.hex === "#000000" ? { hex: "#f0ece4", label: "White" } : ink));
}

export function ToolOptions() {
  useSyncExternalStore(subscribeSelection, getSelectionEpoch, getSelectionEpoch);
  const tool = useUI((s) => s.tool);
  const color = useUI((s) => s.color);
  const nibSize = useUI((s) => s.nibSize);
  const smoothness = useUI((s) => s.smoothness);
  const pendingImage = useUI((s) => s.pendingImage);
  const drawMode = useUI((s) => s.drawMode);
  const selectMode = useUI((s) => s.selectMode);
  const stamp = useUI((s) => s.stamp);
  const setColor = useUI((s) => s.setColor);
  const setNibSize = useUI((s) => s.setNibSize);
  const setSmoothness = useUI((s) => s.setSmoothness);
  const setStamp = useUI((s) => s.setStamp);
  const selection = inspectSelection();
  const showPen = tool === "pen";
  const showText = tool === "text";
  const showLaser = tool === "laser";
  const showShape = tool !== "stamp" && ["rect", "circle", "diamond", "triangle", "cylinder", "note", "frame"].includes(tool);
  const showStamp = tool === "stamp" || (tool === "select" && selection.hasStamp);
  const showArrow = tool === "arrow" || (tool === "select" && selection.hasArrow);
  const showImage = tool === "image";
  const showInk =
    showPen || showText || showShape || showStamp || showArrow || showFillForTool(tool) || drawMode === "arch";

  const applyColor = (hex: string): void => {
    setColor(hex);
    applyStyleToSelection({ color: hex });
  };
  const applySize = (size: number): void => {
    setNibSize(size);
    applyStyleToSelection({ size });
  };

  const colors = inkColors();
  const hasPeek = showInk || showLaser || showImage || tool === "select";
  if (!hasPeek) return null;

  return (
    <div className={styles.peekBody}>
      {showInk ? (
        <>
          <div className={styles.panelRow} role="group" aria-label="Colors">
            {colors.map((ink) => (
              <button
                key={ink.hex}
                type="button"
                className={styles.swatch}
                style={{ background: ink.hex }}
                aria-label={ink.label}
                aria-pressed={color === ink.hex}
                title={ink.label}
                onClick={() => applyColor(ink.hex)}
              />
            ))}
          </div>
          <div className={styles.panelRow} role="group" aria-label="Stroke width">
            {NIB_SIZES.map((nib) => (
              <button
                key={nib.size}
                type="button"
                className={styles.nib}
                aria-label={nib.label}
                aria-pressed={nibSize === nib.size}
                title={nib.label}
                onClick={() => applySize(nib.size)}
              >
                <span
                  className={styles.nibDot}
                  style={{ width: Math.max(4, Math.min(16, nib.size)), height: Math.max(4, Math.min(16, nib.size)) }}
                />
              </button>
            ))}
          </div>
          {showPen ? (
            <div className={styles.panelRow} role="group" aria-label="Smoothness">
              {SMOOTHNESS_LEVELS.map((level) => (
                <button
                  key={level.value}
                  type="button"
                  className={styles.segBtn}
                  aria-pressed={smoothness === level.value}
                  title={level.label}
                  onClick={() => setSmoothness(level.value)}
                >
                  {level.short}
                </button>
              ))}
            </div>
          ) : null}
        </>
      ) : showLaser ? (
        <p className={styles.sideHint}>Hold and drag — the red trail fades, nothing is saved</p>
      ) : showImage ? (
        <p className={styles.sideHint}>
          {pendingImage ? "Click or drag on the canvas to place it" : "Choose a photo or diagram"}
        </p>
      ) : tool === "select" ? (
        <p className={styles.sideHint}>
          {selectMode === "lasso"
            ? "Draw a loop to select · click to pick · Shift adds"
            : "Click to pick · drag empty paper to box-select · Shift adds"}
        </p>
      ) : null}
      {showStamp && drawMode !== "arch" ? (
        <div className={styles.panelRow} role="group" aria-label="Stamp">
          {STAMPS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={styles.segBtn}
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
      ) : null}
    </div>
  );
}
