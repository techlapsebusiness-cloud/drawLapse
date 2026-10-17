import { INK_LINE_LABELS } from "../../engine/inkStyle";
import { applyStyleToSelection } from "../../engine/selection";
import type { ConnectorRoute, FillMode, InkLineStyle, ShapeKind, Tool } from "../../engine/types";
import { EndsIcon, LineStyleIcon, RouteIcon, ToolIcon } from "../icons";
import { useUI, type ConnectorEnds } from "../store";
import type { Ref } from "react";
import { layoutOptionArc, OPTION_RADIUS, pointOnRing } from "./geometry";
import { optionsFor, type OptionGroup } from "./tool-options";
import { BLOOM_SPRING, springEasing } from "./springs";
import type { RotateHandlers } from "./ToolRing";
import styles from "./radial.module.css";

const bloom = springEasing(BLOOM_SPRING.stiffness, BLOOM_SPRING.damping, BLOOM_SPRING.mass);

export function OptionArc({
  offsetDeg,
  open,
  closing,
  spinning,
  reduceMotion,
  tool,
  rotatorRef,
  rotateHandlers,
}: {
  offsetDeg: number;
  open: boolean;
  closing: boolean;
  spinning: boolean;
  reduceMotion: boolean;
  tool: Tool;
  rotatorRef: Ref<HTMLDivElement>;
  rotateHandlers: RotateHandlers;
}) {
  const drawMode = useUI((s) => s.drawMode);
  const optionTick = useUI(
    (s) =>
      `${s.color}:${s.nibSize}:${s.lineStyle}:${s.fill}:${s.connectorRoute}:${s.connectorEnds}:${s.archGroupFilter}:${s.tool}`,
  );
  void optionTick;
  const groups = optionsFor(tool, drawMode);
  const sizes = groups.map((g) => g.values.length);
  const layout = layoutOptionArc(sizes, offsetDeg, 360);
  const shown = open || closing;
  if (!shown || groups.length === 0) return null;

  const ms = reduceMotion ? 120 : closing ? 100 : bloom.durationMs;
  const ease = reduceMotion ? "ease" : closing ? "ease-in" : bloom.easing;
  const delay0 = reduceMotion || closing || spinning ? 0 : 40;
  const { consumeClick, ...optionRotate } = rotateHandlers;

  return (
    <div ref={rotatorRef} className={styles.ringRotator} aria-label="Tool options">
      <svg
        className={styles.rail}
        width={OPTION_RADIUS * 2 + 8}
        height={OPTION_RADIUS * 2 + 8}
        viewBox={`${-OPTION_RADIUS - 4} ${-OPTION_RADIUS - 4} ${OPTION_RADIUS * 2 + 8} ${OPTION_RADIUS * 2 + 8}`}
        style={{ margin: -OPTION_RADIUS - 4, opacity: open && !closing ? 1 : 0, transition: `opacity ${ms}ms ease` }}
      >
        {layout.rails.map((rail, i) => (
          <path
            key={i}
            d={arcPath(OPTION_RADIUS, rail.startDeg, rail.sweepDeg)}
            fill="none"
            stroke="rgba(240,236,228,0.14)"
            strokeWidth="1.4"
          />
        ))}
      </svg>
      {layout.slots.map((slot, i) => {
        const group = groups[slot.group];
        if (!group) return null;
        const pos = pointOnRing({ x: 0, y: 0 }, OPTION_RADIUS, slot.deg);
        const delay = delay0 + (reduceMotion || spinning ? 0 : Math.min(i * 6, 72));
        const scale = open && !closing ? 1 : closing ? 0.8 : 0.3;
        return (
          <button
            key={`${group.kind}-${slot.index}`}
            type="button"
            className={styles.option}
            aria-label={optionLabel(group, slot.index)}
            aria-pressed={optionPressed(group, slot.index)}
            draggable={false}
            style={{
              transform: `translate(${open && !closing ? pos.x : 0}px, ${open && !closing ? pos.y : 0}px) scale(${scale})`,
              opacity: open && !closing ? 1 : 0,
              transition: spinning
                ? "none"
                : reduceMotion
                  ? `opacity ${ms}ms ease ${delay}ms`
                  : `transform ${ms}ms ${ease} ${delay}ms, opacity ${ms}ms ${ease} ${delay}ms`,
            }}
            onPointerDown={optionRotate.onPointerDown}
            onPointerMove={optionRotate.onPointerMove}
            onPointerUp={optionRotate.onPointerUp}
            onPointerCancel={optionRotate.onPointerCancel}
            onClick={(event) => {
              if (consumeClick()) {
                event.preventDefault();
                return;
              }
              applyOption(group, slot.index);
            }}
          >
            {optionGlyph(group, slot.index)}
          </button>
        );
      })}
    </div>
  );
}

function arcPath(r: number, start: number, sweep: number): string {
  if (sweep <= 0.5) return "";
  const a0 = ((start - 90) * Math.PI) / 180;
  const a1 = ((start + sweep - 90) * Math.PI) / 180;
  const x0 = r * Math.cos(a0);
  const y0 = r * Math.sin(a0);
  const x1 = r * Math.cos(a1);
  const y1 = r * Math.sin(a1);
  const large = sweep > 180 ? 1 : 0;
  return `M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1}`;
}

function optionLabel(group: OptionGroup, index: number): string {
  const v = group.values[index];
  if (group.kind === "ink") return (v as { label: string }).label;
  if (group.kind === "archGroup") return (v as { label: string }).label;
  if (group.kind === "lineStyle") return INK_LINE_LABELS[v as InkLineStyle];
  return `${group.kind} ${String(v)}`;
}

function optionPressed(group: OptionGroup, index: number): boolean {
  const ui = useUI.getState();
  const v = group.values[index];
  switch (group.kind) {
    case "ink":
      return ui.color === (v as { hex: string }).hex;
    case "lineStyle":
      return ui.lineStyle === v;
    case "nib":
    case "eraserSize":
      return ui.nibSize === v;
    case "shapeKind":
      return ui.tool === v;
    case "fillTint":
      return ui.fill === v;
    case "route":
      return ui.connectorRoute === v;
    case "head":
      return ui.connectorEnds === v;
    case "archGroup":
      return ui.archGroupFilter === (v as { id: string }).id;
    default:
      return false;
  }
}

function optionGlyph(group: OptionGroup, index: number) {
  const v = group.values[index];
  if (group.kind === "lineStyle") return <LineStyleIcon style={v as InkLineStyle} />;
  if (group.kind === "ink") {
    return <span className={styles.swatch} style={{ background: (v as { hex: string }).hex }} />;
  }
  if (group.kind === "nib" || group.kind === "eraserSize") {
    const s = Math.max(4, Math.min(16, Number(v)));
    return <span className={styles.swatch} style={{ width: s, height: s, background: "currentColor" }} />;
  }
  if (group.kind === "shapeKind") return <ToolIcon id={v as ShapeKind} />;
  if (group.kind === "fillTint") return <span>{v === "tint" ? "●" : "○"}</span>;
  if (group.kind === "route") return <RouteIcon route={v as ConnectorRoute} />;
  if (group.kind === "head") return <EndsIcon ends={v as ConnectorEnds} />;
  if (group.kind === "textSize") return <span>{v === 16 ? "S" : v === 20 ? "M" : v === 24 ? "L" : "XL"}</span>;
  if (group.kind === "textStyle") return <span>{v === "bold" ? "B" : "I"}</span>;
  if (group.kind === "archGroup") return <span>{String((v as { label: string }).label[0])}</span>;
  return null;
}

function applyOption(group: OptionGroup, index: number): void {
  const ui = useUI.getState();
  const v = group.values[index];
  switch (group.kind) {
    case "lineStyle":
      ui.setLineStyle(v as InkLineStyle);
      applyStyleToSelection({ lineStyle: v as InkLineStyle });
      break;
    case "ink":
      ui.setColor((v as { hex: string }).hex);
      applyStyleToSelection({ color: (v as { hex: string }).hex });
      break;
    case "nib":
    case "eraserSize":
      ui.setNibSize(Number(v));
      applyStyleToSelection({ size: Number(v) });
      break;
    case "shapeKind":
      ui.setTool(v as ShapeKind);
      break;
    case "fillTint":
      ui.setFill(v as FillMode);
      applyStyleToSelection({ fill: v as FillMode });
      break;
    case "route":
      ui.setConnectorRoute(v as ConnectorRoute);
      applyStyleToSelection({ route: v as ConnectorRoute });
      break;
    case "head": {
      const ends = v as ConnectorEnds;
      ui.setConnectorEnds(ends);
      applyStyleToSelection({
        startArrow: ends === "both" ? "arrow" : "none",
        endArrow: ends === "none" ? "none" : "arrow",
      });
      break;
    }
    case "textSize":
      applyStyleToSelection({ textStyle: { fontSize: Number(v) } });
      break;
    case "textStyle":
      applyStyleToSelection({ textStyle: v === "bold" ? { bold: true } : { italic: true } });
      break;
    case "archGroup":
      ui.setDrawMode("arch");
      ui.setTool("stamp");
      ui.setArchGroupFilter((v as { id: string }).id);
      ui.openPanel();
      break;
    default:
      break;
  }
}
