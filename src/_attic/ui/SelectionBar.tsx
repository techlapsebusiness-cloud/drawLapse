import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { toScreen } from "../engine/camera";
import { alignSelection, distributeSelection } from "../engine/align";
import { opacityOf } from "../engine/element";
import { canGroup, canUngroup, groupSelection, ungroupSelection } from "../engine/groups";
import { bringToFront, sendToBack } from "../engine/layout";
import {
  applyStyleToSelection,
  deleteHandlePos,
  editHandlePos,
  rotateHandlePos,
  selectedConnectors,
  selectedShapes,
  selectedStrokes,
  selectionFrame,
  selectionIsLocked,
  toggleLockSelection,
} from "../engine/selection";
import { getCameraEpoch, getSelectionEpoch, scene, subscribeCamera, subscribeSelection } from "../engine/scene";
import { linkShapes } from "../engine/connect";
import { isBindableShape } from "../engine/recognize";
import { isTextStyleHost, isTextEditing, resolveTextStyle, TEXT_SIZE_PRESETS } from "../engine/text";
import { INK_LINE_LABELS, lineStyleOf, nextInkLineStyle } from "../engine/inkStyle";
import type { TextAlign, TextList, TextStyle } from "../engine/types";
import { chromeBottomPx, getChromeBottomEpoch, subscribeChromeBottom } from "./chromeLayout";
import { LineStyleIcon } from "./icons";
import { INK_COLORS, NIB_SIZES, useUI } from "./store";
import { modKey } from "../shortcuts";
import styles from "./SelectionBar.module.css";

type Anchor = { x: number; y: number; flip: boolean };

function textHosts() {
  return [...selectedShapes().filter(isTextStyleHost), ...selectedConnectors()];
}

function inspect() {
  const shapes = selectedShapes();
  const strokes = selectedStrokes();
  const connectors = selectedConnectors();
  const hosts = textHosts();
  const count = shapes.length + strokes.length + connectors.length;
  const first = shapes[0] ?? strokes[0] ?? connectors[0];
  const text = hosts[0] ? resolveTextStyle(hosts[0]) : null;
  const textOnly =
    count > 0 && strokes.length === 0 && connectors.length === 0 && shapes.every((s) => s.kind === "text");
  return {
    count,
    color: first?.color,
    size: first?.size,
    fill: shapes.find((s) => s.fill)?.fill ?? "none",
    opacity: first ? opacityOf(first) : 1,
    locked: selectionIsLocked(),
    canGroup: canGroup(),
    canUngroup: canUngroup(),
    hasStamp: shapes.some((s) => s.kind === "stamp"),
    step: first && "step" in first ? first.step ?? 0 : 0,
    flow: connectors[0]?.flow,
    pulse: shapes.find((s) => s.kind === "stamp")?.pulse,
    hasInk:
      !textOnly &&
      (strokes.length > 0 || shapes.some((s) => s.kind !== "image") || connectors.length > 0),
    hasFill: shapes.some(
      (s) =>
        s.kind === "rect" ||
        s.kind === "circle" ||
        s.kind === "polygon" ||
        s.kind === "cylinder" ||
        s.kind === "stamp",
    ),
    hasStrokes: strokes.length > 0,
    lineStyle: lineStyleOf(strokes[0]),
    hasArrow: connectors.length > 0 || shapes.some((s) => s.kind === "arrow"),
    connectPair:
      strokes.length === 0 &&
      connectors.length === 0 &&
      shapes.filter(isBindableShape).length === 2,
    hasText: hosts.length > 0,
    textOnly,
    text,
  };
}

const BELOW_GAP = 22;

/** Flip above the selection when the bar, placed below it, would reach into the bottom chrome. */
export function shouldFlip(belowY: number, barH: number, viewH: number, floor: number): boolean {
  return belowY + BELOW_GAP + barH > viewH - floor;
}

function readAnchor(barH: number): Anchor | null {
  if (scene.selectedIds.length === 0) return null;
  const scale = scene.camera.scale;
  const frame = selectionFrame(scale);
  if (!frame) return null;
  const del = deleteHandlePos(frame, scale);
  const edit = editHandlePos(frame, scale);
  const below = toScreen((del.x + edit.x) / 2, (del.y + edit.y) / 2);
  const viewH = window.innerHeight;
  const floor = chromeBottomPx();
  if (shouldFlip(below.y, barH, viewH, floor)) {
    const top = rotateHandlePos(frame, scale);
    const above = toScreen(top.x, top.y);
    return { x: above.x, y: above.y - 18, flip: true };
  }
  return { x: below.x, y: below.y + BELOW_GAP, flip: false };
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" className={styles.icon}>
      {children}
    </svg>
  );
}

function AlignIcon({ align }: { align: TextAlign }) {
  const bars =
    align === "left"
      ? ["4 7h12", "4 12h16", "4 17h10"]
      : align === "right"
        ? ["8 7h12", "4 12h16", "10 17h10"]
        : ["6 7h12", "4 12h16", "7 17h10"];
  return (
    <Icon>
      {bars.map((d) => (
        <path key={d} d={`M${d}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      ))}
    </Icon>
  );
}

function BoldIcon() {
  return (
    <Icon>
      <path
        d="M7 5.5h6.2a3.4 3.4 0 0 1 0 6.8H7V5.5Zm0 6.8h7.1a3.5 3.5 0 0 1 0 7H7v-7Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </Icon>
  );
}

function ItalicIcon() {
  return (
    <Icon>
      <path d="M14 5.5H9.2M14.8 18.5H10M13.2 5.5 10.8 18.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </Icon>
  );
}

function UnderlineIcon() {
  return (
    <Icon>
      <path d="M7 5.5v7.2a5 5 0 0 0 10 0V5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M6 19.2h12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </Icon>
  );
}

function ListNoneIcon() {
  return (
    <Icon>
      <path d="M5 8h14M5 12h14M5 16h10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </Icon>
  );
}

function ListBulletIcon() {
  return (
    <Icon>
      <circle cx="6" cy="8" r="1.2" fill="currentColor" />
      <circle cx="6" cy="12" r="1.2" fill="currentColor" />
      <circle cx="6" cy="16" r="1.2" fill="currentColor" />
      <path d="M10 8h9M10 12h9M10 16h7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </Icon>
  );
}

function ListNumberIcon() {
  return (
    <Icon>
      <path d="M5.2 6.6h2.2v5.2M5.2 11.8h2.4M5 15.2h2.8l-2.6 3.2h2.8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11 8h8M11 12h8M11 16h6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </Icon>
  );
}

function LayerFrontIcon() {
  return (
    <Icon>
      <rect x="6" y="5" width="10" height="8" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <rect x="8" y="11" width="10" height="8" rx="1.4" fill="currentColor" opacity="0.22" stroke="currentColor" strokeWidth="1.6" />
    </Icon>
  );
}

function LayerBackIcon() {
  return (
    <Icon>
      <rect x="8" y="11" width="10" height="8" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <rect x="6" y="5" width="10" height="8" rx="1.4" fill="currentColor" opacity="0.22" stroke="currentColor" strokeWidth="1.6" />
    </Icon>
  );
}

export function SelectionBar({ floating = true }: { floating?: boolean }) {
  useSyncExternalStore(subscribeSelection, getSelectionEpoch, getSelectionEpoch);
  useSyncExternalStore(subscribeCamera, getCameraEpoch, getCameraEpoch);
  useSyncExternalStore(subscribeChromeBottom, getChromeBottomEpoch, getChromeBottomEpoch);
  const setColor = useUI((s) => s.setColor);
  const setNibSize = useUI((s) => s.setNibSize);
  const setLineStyle = useUI((s) => s.setLineStyle);
  const setFill = useUI((s) => s.setFill);
  const setConnectorDashed = useUI((s) => s.setConnectorDashed);
  const setConnectorRoute = useUI((s) => s.setConnectorRoute);
  const setConnectorEnds = useUI((s) => s.setConnectorEnds);
  const storeColor = useUI((s) => s.color);
  const storeSize = useUI((s) => s.nibSize);
  const connectorDashed = useUI((s) => s.connectorDashed);
  const connectorRoute = useUI((s) => s.connectorRoute);
  const connectorEnds = useUI((s) => s.connectorEnds);
  const editOpen = useUI((s) => s.selectionEditOpen);
  const info = inspect();
  const mod = modKey();
  const [barH, setBarH] = useState(0);
  const anchor = floating && info.count > 0 ? readAnchor(barH) : null;
  const [colorOpen, setColorOpen] = useState(false);
  const [textColorOpen, setTextColorOpen] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setColorOpen(false);
    setTextColorOpen(false);
  }, [info.count]);

  useEffect(() => {
    const onPointer = (event: PointerEvent): void => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (barRef.current?.contains(target)) return;
      setColorOpen(false);
      setTextColorOpen(false);
    };
    window.addEventListener("pointerdown", onPointer);
    return () => window.removeEventListener("pointerdown", onPointer);
  }, []);

  useLayoutEffect(() => {
    if (!floating) return;
    const el = barRef.current;
    if (!el || !anchor) return;
    const rect = el.getBoundingClientRect();
    const h = Math.round(rect.height);
    if (h !== barH) setBarH(h);
    const pad = 8;
    let dx = 0;
    if (rect.left < pad) dx = pad - rect.left;
    else if (rect.right > window.innerWidth - pad) dx = window.innerWidth - pad - rect.right;
    const base = anchor.flip ? "translate(-50%, -100%)" : "translate(-50%, 0)";
    el.style.transform = dx ? `${base} translateX(${dx}px)` : base;
  }, [anchor, floating, barH]);

  if (isTextEditing()) return null;
  if (!editOpen || info.count === 0) return null;
  if (floating && !anchor) return null;

  const inkColors = INK_COLORS.map((ink) =>
    ink.hex === "#000000" ? { hex: "#f0ece4", label: "White" } : ink,
  );
  const color = info.color ?? storeColor;
  const size = info.size ?? storeSize;
  const textColors = info.text?.color === "#2a2620" ? [{ hex: "#2a2620", label: "Ink" }, ...inkColors] : inkColors;

  const applyColor = (hex: string): void => {
    setColor(hex);
    applyStyleToSelection({ color: hex });
  };
  const applySize = (next: number): void => {
    setNibSize(next);
    applyStyleToSelection({ size: next });
  };
  const cycleFill = (): void => {
    const order = ["none", "tint", "solid"] as const;
    const next = order[(order.indexOf(info.fill === "solid" || info.fill === "tint" ? info.fill : "none") + 1) % order.length] ?? "none";
    setFill(next);
    applyStyleToSelection({ fill: next });
  };
  const cycleLine = (): void => {
    const next = !connectorDashed;
    setConnectorDashed(next);
    applyStyleToSelection({ dashed: next });
  };
  const cycleRoute = (): void => {
    const order = ["straight", "curve", "z"] as const;
    const next = order[(order.indexOf(connectorRoute) + 1) % order.length] ?? "straight";
    setConnectorRoute(next);
    applyStyleToSelection({ route: next });
  };
  const cycleHeads = (): void => {
    const order = ["none", "arrow", "both"] as const;
    const next = order[(order.indexOf(connectorEnds) + 1) % order.length] ?? "arrow";
    setConnectorEnds(next);
    applyStyleToSelection({
      startArrow: next === "both" ? "arrow" : "none",
      endArrow: next === "none" ? "none" : "arrow",
    });
  };
  const applyText = (patch: TextStyle): void => {
    applyStyleToSelection({ textStyle: patch });
  };

  return (
    <div
      ref={barRef}
      className={floating ? styles.bar : styles.sheetSelect}
      data-selection-bar=""
      role="toolbar"
      aria-label="Selection style"
      style={
        floating && anchor
          ? { left: anchor.x, top: anchor.y, transform: anchor.flip ? "translate(-50%, -100%)" : "translate(-50%, 0)" }
          : undefined
      }
      onPointerDown={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.preventDefault()}
    >
      {info.connectPair ? (
        <button
          type="button"
          className={styles.segBtn}
          aria-label="Connect"
          title="Connect — Enter"
          onClick={() => {
            const shapes = selectedShapes().filter(isBindableShape);
            const from = shapes[0];
            const to = shapes[1];
            if (from && to) linkShapes(from.id, to.id, null, null);
          }}
        >
          Connect
        </button>
      ) : null}
      {info.hasInk && !info.hasText ? (
        <>
          <div className={styles.colorHost}>
            <button
              type="button"
              className={styles.colorChip}
              style={{ background: color }}
              aria-label="Stroke color"
              aria-expanded={colorOpen}
              title="Stroke color"
              onClick={() => {
                setTextColorOpen(false);
                setColorOpen((open) => !open);
              }}
            />
            {colorOpen ? (
              <div className={styles.colorPop} role="group" aria-label="Stroke colors">
                {inkColors.map((ink) => (
                  <button
                    key={ink.hex}
                    type="button"
                    className={styles.swatch}
                    style={{ background: ink.hex }}
                    aria-label={ink.label}
                    aria-pressed={color.toLowerCase() === ink.hex.toLowerCase()}
                    title={ink.label}
                    onClick={() => {
                      applyColor(ink.hex);
                      setColorOpen(false);
                    }}
                  />
                ))}
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className={styles.iconBtn}
            aria-label="Stroke width"
            title="Stroke width"
            onClick={() => {
              const sizes = NIB_SIZES.slice(0, 5);
              const i = sizes.findIndex((nib) => nib.size === size);
              const next = sizes[(i + 1) % sizes.length];
              if (next) applySize(next.size);
            }}
          >
            <span
              className={styles.nibDot}
              style={{
                width: Math.max(4, Math.min(14, size)),
                height: Math.max(4, Math.min(14, size)),
              }}
            />
          </button>
          {info.hasStrokes ? (
            <button
              type="button"
              className={styles.iconBtn}
              aria-label={`Line · ${INK_LINE_LABELS[info.lineStyle]}`}
              title={`Line · ${INK_LINE_LABELS[info.lineStyle]}`}
              onClick={() => {
                const next = nextInkLineStyle(info.lineStyle);
                setLineStyle(next);
                applyStyleToSelection({ lineStyle: next });
              }}
            >
              <LineStyleIcon style={info.lineStyle} />
            </button>
          ) : null}
        </>
      ) : null}
      {info.hasArrow && !info.hasText ? (
        <>
          {info.hasInk ? <span className={styles.rule} aria-hidden="true" /> : null}
          <button
            type="button"
            className={styles.action}
            title={connectorDashed ? "Line · Dashed" : "Line · Solid"}
            onClick={cycleLine}
          >
            {connectorDashed ? "Dashed" : "Solid"}
          </button>
          <button
            type="button"
            className={styles.action}
            title={`Route · ${connectorRoute === "z" ? "Z" : connectorRoute}`}
            onClick={cycleRoute}
          >
            {connectorRoute === "z" ? "Z" : connectorRoute === "curve" ? "Curve" : "Straight"}
          </button>
          <button
            type="button"
            className={styles.action}
            title={
              connectorEnds === "both" ? "Heads · Both" : connectorEnds === "none" ? "Heads · None" : "Heads · End"
            }
            onClick={cycleHeads}
          >
            {connectorEnds === "both" ? "Both" : connectorEnds === "none" ? "None" : "End"}
          </button>
        </>
      ) : null}
      {info.hasFill && !info.hasText ? (
        <>
          <span className={styles.rule} aria-hidden="true" />
          <button
            type="button"
            className={styles.action}
            aria-pressed={info.fill !== "none"}
            title={`Fill · ${info.fill}`}
            onClick={cycleFill}
          >
            {info.fill === "solid" ? "Solid" : info.fill === "tint" ? "Tint" : "Fill"}
          </button>
        </>
      ) : null}
      {info.hasText && info.text ? (
        <>
          {info.hasInk || info.hasArrow || info.hasFill ? <span className={styles.rule} aria-hidden="true" /> : null}
          <div className={styles.colorHost}>
            <button
              type="button"
              className={styles.textColor}
              aria-label="Text color"
              aria-expanded={textColorOpen}
              title="Text color"
              onClick={() => {
                setColorOpen(false);
                setTextColorOpen((open) => !open);
              }}
            >
              <span className={styles.textColorLetter}>A</span>
              <span className={styles.textColorBar} style={{ background: info.text.color }} />
            </button>
            {textColorOpen ? (
              <div className={styles.colorPop} role="group" aria-label="Text colors">
                {textColors.map((ink) => (
                  <button
                    key={ink.hex}
                    type="button"
                    className={styles.swatch}
                    style={{ background: ink.hex }}
                    aria-label={ink.label}
                    aria-pressed={info.text?.color.toLowerCase() === ink.hex.toLowerCase()}
                    title={ink.label}
                    onClick={() => {
                      applyText({ color: ink.hex });
                      setTextColorOpen(false);
                    }}
                  />
                ))}
              </div>
            ) : null}
          </div>
          <div className={styles.seg} role="group" aria-label="Text size">
            {TEXT_SIZE_PRESETS.map((preset) => (
              <button
                key={preset.size}
                type="button"
                className={styles.segBtn}
                aria-pressed={Math.abs((info.text?.fontSize ?? 0) - preset.size) < 0.5}
                title={`Size ${preset.size}`}
                onClick={() => applyText({ fontSize: preset.size })}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <div className={styles.seg} role="group" aria-label="Emphasis">
            <button
              type="button"
              className={styles.iconBtn}
              aria-pressed={info.text.bold}
              title={`Bold — ${mod}B`}
              onClick={() => applyText({ bold: !info.text?.bold })}
            >
              <BoldIcon />
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              aria-pressed={info.text.italic}
              title={`Italic — ${mod}I`}
              onClick={() => applyText({ italic: !info.text?.italic })}
            >
              <ItalicIcon />
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              aria-pressed={info.text.underline}
              title={`Underline — ${mod}U`}
              onClick={() => applyText({ underline: !info.text?.underline })}
            >
              <UnderlineIcon />
            </button>
          </div>
          <div className={styles.seg} role="group" aria-label="Align">
            {(["left", "center", "right"] as const).map((align: TextAlign) => (
              <button
                key={align}
                type="button"
                className={styles.iconBtn}
                aria-pressed={info.text?.align === align}
                title={`Align ${align}`}
                onClick={() => applyText({ align })}
              >
                <AlignIcon align={align} />
              </button>
            ))}
          </div>
          <div className={styles.seg} role="group" aria-label="List">
            {(
              [
                ["none", "No list", ListNoneIcon],
                ["bullet", "Bulleted list", ListBulletIcon],
                ["number", "Numbered list", ListNumberIcon],
              ] as const
            ).map(([list, title, Glyph]) => (
              <button
                key={list}
                type="button"
                className={styles.iconBtn}
                aria-pressed={info.text?.list === list}
                title={title}
                onClick={() => applyText({ list: list as TextList })}
              >
                <Glyph />
              </button>
            ))}
          </div>
        </>
      ) : null}
      <span className={styles.rule} aria-hidden="true" />
      <div className={styles.seg} role="group" aria-label="Arrange">
        <button type="button" className={styles.iconBtn} title={`Group — ${mod}G`} disabled={!info.canGroup} onClick={() => groupSelection()}>
          G
        </button>
        <button type="button" className={styles.iconBtn} title={`Ungroup — ${mod}⇧G`} disabled={!info.canUngroup} onClick={() => ungroupSelection()}>
          U
        </button>
        <button type="button" className={styles.iconBtn} title={`Bring to front — ${mod}]`} onClick={() => bringToFront()}>
          <LayerFrontIcon />
        </button>
        <button type="button" className={styles.iconBtn} title={`Send to back — ${mod}[`} onClick={() => sendToBack()}>
          <LayerBackIcon />
        </button>
        <button type="button" className={styles.iconBtn} title="Lock" aria-pressed={info.locked} onClick={() => toggleLockSelection()}>
          {info.locked ? "L" : "l"}
        </button>
      </div>
      {info.count >= 2 ? (
        <div className={styles.seg} role="group" aria-label="Align">
          <button type="button" className={styles.action} title="Align left" onClick={() => alignSelection("x", "start")}>
            L
          </button>
          <button type="button" className={styles.action} title="Align center" onClick={() => alignSelection("x", "center")}>
            C
          </button>
          <button type="button" className={styles.action} title="Align right" onClick={() => alignSelection("x", "end")}>
            R
          </button>
          {info.count >= 3 ? (
            <button type="button" className={styles.action} title="Distribute" onClick={() => distributeSelection("x")}>
              Dist
            </button>
          ) : null}
        </div>
      ) : null}
      <label className={styles.action} title="Opacity">
        Op
        <input
          type="range"
          min={0.15}
          max={1}
          step={0.05}
          value={info.opacity}
          aria-label="Opacity"
          onChange={(event) => applyStyleToSelection({ opacity: Number(event.target.value) })}
        />
      </label>
      {info.hasArrow ? (
        <button
          type="button"
          className={styles.action}
          aria-pressed={Boolean(info.flow?.reverse)}
          title="Reverse flow"
          onClick={() => applyStyleToSelection({ flow: { reverse: !info.flow?.reverse } })}
        >
          Flow
        </button>
      ) : null}
      {info.hasStamp ? (
        <button
          type="button"
          className={styles.action}
          aria-pressed={info.pulse?.enabled !== false}
          title="Pulse"
          onClick={() => applyStyleToSelection({ pulse: { enabled: info.pulse?.enabled === false } })}
        >
          Pulse
        </button>
      ) : null}
      <button
        type="button"
        className={styles.action}
        title="Build-up step"
        onClick={() => applyStyleToSelection({ step: (info.step ?? 0) + 1 })}
      >
        Step {info.step ?? 0}
      </button>
    </div>
  );
}
