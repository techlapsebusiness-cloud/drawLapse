import { useUI } from "../ui/store";
import { drawProviderLogo } from "./archLogos";
import { isExternalStamp, stampLabel, ARCH_REGISTRY } from "./stamps";
import { layoutStyledText, resolveStampTitleStyle } from "./textStyle";
import { MONO_FONT } from "./textMeasure";
import { NODE_ACCENT, NODE_RADIUS, PAPER_THEMES, STROKE_NODE, STROKE_WIRE } from "./theme";
import type { StampKind, TextStyle, Vec2 } from "./types";

type Box = {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  size: number;
  text?: string;
  stamp?: StampKind;
  textStyle?: TextStyle;
};
type Hull = { x: number; y: number; w: number; h: number };
type ArchLayoutShape = {
  x: number;
  y: number;
  w: number;
  h: number;
  size?: number;
  color?: string;
  text?: string;
  stamp?: StampKind;
  textStyle?: TextStyle;
};

export function archIconLayout(
  shape: ArchLayoutShape,
  hideLabel = false,
): { cx: number; cy: number; s: number; labelH: number; labelW: number } {
  const title = hideLabel ? "" : shape.text?.trim() || stampLabel(shape.stamp);
  const style = resolveStampTitleStyle(shape);
  const wrapW = Math.max(24, shape.w - 8);
  const layout = title
    ? layoutStyledText(title, wrapW, style.fontCss, style.list)
    : layoutStyledText(" ", wrapW, style.fontCss, "none");
  const labelH = title ? layout.h + 6 : 0;
  const labelW = title ? layout.w : 0;
  const s = Math.min(9, Math.max(7, shape.h * 0.16));
  return {
    cx: shape.x + 22,
    cy: shape.y + shape.h / 2,
    s,
    labelH,
    labelW,
  };
}

const GROUP_ACCENT: Record<string, string> = {
  compute: "#1e3a8a",
  database: "#166534",
  cache: "#9f1239",
  cloud: "#c2410c",
  payments: "#6d28d9",
};

function kindAccent(stamp: StampKind | undefined): string {
  const group = ARCH_REGISTRY.find((item) => item.id === stamp)?.group;
  return (group && GROUP_ACCENT[group]) || "#1e3a8a";
}

function ellipsis(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let next = text;
  while (next.length > 1 && ctx.measureText(`${next}…`).width > maxW) next = next.slice(0, -1);
  return `${next}…`;
}

function hull(x0: number, y0: number, x1: number, y1: number): Hull {
  return { x: x0, y: y0, w: Math.max(8, x1 - x0), h: Math.max(8, y1 - y0) };
}

function inflate(box: Hull, pad: number): Hull {
  return { x: box.x - pad, y: box.y - pad, w: box.w + pad * 2, h: box.h + pad * 2 };
}

function unionHull(a: Hull, b: Hull): Hull {
  const x0 = Math.min(a.x, b.x);
  const y0 = Math.min(a.y, b.y);
  const x1 = Math.max(a.x + a.w, b.x + b.w);
  const y1 = Math.max(a.y + a.h, b.y + b.h);
  return hull(x0, y0, x1, y1);
}

function strokePad(size: number | undefined): number {
  return Math.max(1, Math.max(2, (size ?? 2) * 0.55) / 2);
}

/** Painted icon AABB in layout units — not the layout square `cx ± s`. */
function archIconPaintBox(cx: number, cy: number, s: number, kind: StampKind | undefined): Hull {
  const around = (l: number, t: number, r: number, b: number): Hull =>
    hull(cx - l * s, cy - t * s, cx + r * s, cy + b * s);
  switch (kind) {
    case "queue":
      return around(1.02, 0.7, 0.96, 0.7);
    case "server":
      return around(0.95, 0.98, 0.95, 0.94);
    case "cache":
      return around(0.95, 0.93, 0.95, 0.77);
    case "db":
      return around(1, 0.87, 1, 0.87);
    case "storage":
      return around(0.95, 0.85, 0.85, 0.9);
    case "function":
      return around(0.9, 1, 0.7, 1);
    case "loadBalancer":
      return around(1.05, 0.94, 1.05, 0.82);
    case "gateway":
      return around(1.03, 1.03, 1.03, 1.03);
    case "eventBus":
      return around(1.05, 0.95, 1.05, 0.95);
    case "cart":
      return around(0.95, 0.55, 0.92, 0.84);
    case "payment":
      return around(1.05, 0.68, 1.05, 0.68);
    case "auth":
      return around(0.72, 0.63, 0.72, 0.97);
    case "cloud":
      return around(0.9, 0.8, 0.8, 0.6);
    case "monitor":
      return around(1.12, 0.77, 1.12, 0.7);
    case "person":
      return around(0.85, 0.93, 0.85, 0.95);
    case "users":
      return around(1.08, 0.93, 1.06, 0.95);
    case "laptop":
      return hull(cx - s * 1.15, cy - s * 0.72, cx + s * 1.15, cy + s * 0.75);
    case "phone":
      return around(0.45, 1, 0.45, 1);
    case "client": {
      const lx = cx - s * 0.5;
      const ls = s * 0.78;
      const px = cx + s * 0.78;
      const ps = s * 0.48;
      return hull(
        Math.min(lx - ls * 1.15, px - ps * 0.45),
        Math.min(cy - ls * 0.72, cy - ps),
        Math.max(lx + ls * 1.15, px + ps * 0.45),
        Math.max(cy + ls * 0.75, cy + ps),
      );
    }
    default:
      return around(1, 1, 1, 1);
  }
}

function archLabelBox(shape: ArchLayoutShape, layout: ReturnType<typeof archIconLayout>): Hull | null {
  if (layout.labelH <= 0) return null;
  const lw = Math.min(shape.w - 8, Math.max(8, layout.labelW));
  return {
    x: layout.cx - lw / 2,
    y: shape.y + shape.h - layout.labelH,
    w: lw,
    h: layout.labelH,
  };
}

function archIconHull(shape: ArchLayoutShape): Hull {
  const { cx, cy, s } = archIconLayout(shape);
  return inflate(archIconPaintBox(cx, cy, s, shape.stamp), strokePad(shape.size));
}

export function archIconCenter(shape: ArchLayoutShape): { x: number; y: number } {
  const icon = archIconHull(shape);
  return { x: icon.x + icon.w / 2, y: icon.y + icon.h / 2 };
}

/** Tight AABB of the painted glyph. Connector binding uses the node box. */
export function archContentBox(shape: ArchLayoutShape): Hull {
  const layout = archIconLayout(shape);
  const icon = inflate(archIconPaintBox(layout.cx, layout.cy, layout.s, shape.stamp), strokePad(shape.size));
  const label = archLabelBox(shape, layout);
  return label ? unionHull(icon, label) : icon;
}

function boxAnchors(box: Hull): Vec2[] {
  const mx = box.x + box.w / 2;
  const my = box.y + box.h / 2;
  const x1 = box.x + box.w;
  const y1 = box.y + box.h;
  return [
    { x: mx, y: box.y },
    { x: x1, y: box.y },
    { x: x1, y: my },
    { x: x1, y: y1 },
    { x: mx, y: y1 },
    { x: box.x, y: y1 },
    { x: box.x, y: my },
    { x: box.x, y: box.y },
  ];
}

/** Outward edge of each painted terminal — not the title band. */
function archKindAnchors(
  cx: number,
  cy: number,
  s: number,
  kind: StampKind | undefined,
  pad: number,
): Vec2[] | null {
  if (kind === "eventBus") {
    const r = s * 0.2 + pad;
    return [
      { x: cx, y: cy - s * 0.75 - r },
      { x: cx + s * 0.85 + r, y: cy },
      { x: cx, y: cy + s * 0.75 + r },
      { x: cx - s * 0.85 - r, y: cy },
    ];
  }
  if (kind === "gateway") {
    const dist = s * 1.03 + pad;
    return [-2.2, -0.7, 0.7, 2.2].map((a) => ({
      x: cx + Math.cos(a) * dist,
      y: cy + Math.sin(a) * dist,
    }));
  }
  if (kind === "loadBalancer") {
    const topR = s * 0.22 + pad;
    const botR = s * 0.2 + pad;
    return [
      { x: cx, y: cy - s * 0.72 - topR },
      ...[-0.85, 0, 0.85].map((dx) => ({ x: cx + s * dx, y: cy + s * 0.62 + botR })),
    ];
  }
  return null;
}

/** N/E/S/W sit on the glyph. Hub stamps use their painted terminals. */
export function archNodeAnchors(shape: ArchLayoutShape): Vec2[] {
  const layout = archIconLayout(shape);
  const pad = strokePad(shape.size);
  const terminals = archKindAnchors(layout.cx, layout.cy, layout.s, shape.stamp, pad);
  if (terminals) return terminals;
  return boxAnchors(inflate(archIconPaintBox(layout.cx, layout.cy, layout.s, shape.stamp), pad));
}

export function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function paint(ctx: CanvasRenderingContext2D, fill: string | null): void {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.stroke();
}

/** Uniform node: surface, 4px kind bar, outline icon, label, optional runtime meta. */
export function drawArchCard(
  ctx: CanvasRenderingContext2D,
  shape: Box & { meta?: string },
  fill: string | null,
  hideLabel = false,
): void {
  void fill;
  const theme = useUI.getState().paperTheme === "cream" ? "paper" : useUI.getState().paperTheme;
  const palette = PAPER_THEMES[theme];
  const title = hideLabel ? "" : shape.text?.trim() || stampLabel(shape.stamp);
  const meta = hideLabel ? "" : shape.meta?.trim() ?? "";
  const { cx, cy, s: iconS } = archIconLayout(shape, hideLabel);
  const external = isExternalStamp(shape.stamp);
  const radius = Math.min(NODE_RADIUS, shape.h / 2, shape.w / 2);

  ctx.save();
  roundedRectPath(ctx, shape.x, shape.y, shape.w, shape.h, radius);
  ctx.fillStyle = palette.ui;
  ctx.fill();
  ctx.lineWidth = STROKE_NODE;
  ctx.strokeStyle = external ? palette.ink : palette.border;
  if (external) ctx.setLineDash([4, 3]);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.save();
  roundedRectPath(ctx, shape.x, shape.y, shape.w, shape.h, radius);
  ctx.clip();
  ctx.fillStyle = kindAccent(shape.stamp);
  ctx.fillRect(shape.x, shape.y, NODE_ACCENT, shape.h);
  ctx.restore();

  ctx.lineWidth = STROKE_WIRE;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = palette.ink;
  ctx.fillStyle = palette.ink;
  drawArchIcon(ctx, shape.stamp ?? "server", cx, cy, iconS, null);

  const textX = shape.x + 38;
  const textW = Math.max(16, shape.w - 46);
  if (title) {
    ctx.font = `500 12.5px "IBM Plex Sans", ui-sans-serif, system-ui, sans-serif`;
    ctx.fillStyle = palette.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const label = ellipsis(ctx, title, textW);
    ctx.fillText(label, textX, meta ? shape.y + shape.h / 2 - 8 : shape.y + shape.h / 2);
  }
  if (meta) {
    ctx.font = `400 10.5px ${MONO_FONT}`;
    ctx.fillStyle = palette.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(ellipsis(ctx, meta, textW), textX, shape.y + shape.h / 2 + 9);
  }
  ctx.restore();
}

export function drawArchIcon(
  ctx: CanvasRenderingContext2D,
  kind: StampKind,
  cx: number,
  cy: number,
  s: number,
  fill: string | null = null,
): void {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  if (drawProviderLogo(ctx, kind, cx, cy, s)) {
    ctx.restore();
    return;
  }
  switch (kind) {
    case "client":
      drawLaptop(ctx, cx - s * 0.5, cy, s * 0.78, fill);
      drawPhone(ctx, cx + s * 0.78, cy + s * 0.08, s * 0.48, fill);
      break;
    case "laptop":
      drawLaptop(ctx, cx, cy, s, fill);
      break;
    case "phone":
      drawPhone(ctx, cx, cy, s, fill);
      break;
    case "cdn":
      ctx.beginPath();
      ctx.arc(cx, cy, s, 0, Math.PI * 2);
      paint(ctx, fill);
      ctx.beginPath();
      ctx.ellipse(cx, cy, s * 0.42, s, 0, 0, Math.PI * 2);
      ctx.moveTo(cx - s, cy);
      ctx.lineTo(cx + s, cy);
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx, cy + s);
      ctx.stroke();
      break;
    case "gateway":
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.28, 0, Math.PI * 2);
      paint(ctx, fill);
      for (const a of [-2.2, -0.7, 0.7, 2.2]) {
        const x = cx + Math.cos(a) * s * 0.85;
        const y = cy + Math.sin(a) * s * 0.85;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * s * 0.32, cy + Math.sin(a) * s * 0.32);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, s * 0.18, 0, Math.PI * 2);
        paint(ctx, fill);
      }
      break;
    case "loadBalancer":
      ctx.beginPath();
      ctx.arc(cx, cy - s * 0.72, s * 0.22, 0, Math.PI * 2);
      paint(ctx, fill);
      for (const dx of [-0.85, 0, 0.85]) {
        ctx.beginPath();
        ctx.moveTo(cx, cy - s * 0.5);
        ctx.lineTo(cx + s * dx, cy + s * 0.38);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + s * dx, cy + s * 0.62, s * 0.2, 0, Math.PI * 2);
        paint(ctx, fill);
      }
      break;
    case "server":
      for (const dy of [-0.7, 0, 0.7]) {
        roundedRectPath(ctx, cx - s * 0.95, cy + s * dy - s * 0.28, s * 1.9, s * 0.52, s * 0.08);
        paint(ctx, fill);
        ctx.beginPath();
        ctx.arc(cx - s * 0.62, cy + s * dy, s * 0.09, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - s * 0.35, cy + s * dy);
        ctx.lineTo(cx + s * 0.7, cy + s * dy);
        ctx.stroke();
      }
      break;
    case "workers":
      drawGear(ctx, cx, cy, s, fill);
      break;
    case "function":
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.55, cy - s);
      ctx.quadraticCurveTo(cx - s * 0.9, cy, cx - s * 0.15, cy);
      ctx.quadraticCurveTo(cx + s * 0.55, cy, cx + s * 0.2, cy + s);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + s * 0.15, cy - s * 0.35);
      ctx.lineTo(cx + s * 0.7, cy);
      ctx.lineTo(cx + s * 0.15, cy + s * 0.35);
      ctx.stroke();
      break;
    case "db":
      drawDbBody(ctx, cx, cy, s, fill);
      break;
    case "cache":
      drawCacheBody(ctx, cx, cy, s, fill);
      break;
    case "queue":
      for (let i = -1; i <= 1; i++) {
        roundedRectPath(ctx, cx + i * s * 0.7 - s * 0.32, cy - s * 0.7, s * 0.58, s * 1.4, s * 0.08);
        paint(ctx, fill);
      }
      break;
    case "storage":
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.85, cy + s * 0.15);
      ctx.lineTo(cx - s * 0.35, cy - s * 0.85);
      ctx.lineTo(cx + s * 0.85, cy - s * 0.85);
      ctx.lineTo(cx + s * 0.35, cy + s * 0.15);
      ctx.closePath();
      paint(ctx, fill);
      roundedRectPath(ctx, cx - s * 0.95, cy + s * 0.05, s * 1.5, s * 0.85, s * 0.16);
      paint(ctx, fill);
      break;
    case "eventBus":
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.85, cy);
      ctx.lineTo(cx + s * 0.85, cy);
      ctx.moveTo(cx, cy - s * 0.75);
      ctx.lineTo(cx, cy + s * 0.75);
      ctx.stroke();
      for (const [x, y] of [
        [cx, cy],
        [cx - s * 0.85, cy],
        [cx + s * 0.85, cy],
        [cx, cy - s * 0.75],
        [cx, cy + s * 0.75],
      ] as const) {
        ctx.beginPath();
        ctx.arc(x, y, s * 0.2, 0, Math.PI * 2);
        paint(ctx, fill);
      }
      break;
    case "users":
    case "person":
      drawPerson(ctx, kind === "users" ? cx - s * 0.42 : cx, cy, kind === "users" ? s * 0.78 : s, fill);
      if (kind === "users") drawPerson(ctx, cx + s * 0.48, cy + s * 0.08, s * 0.68, fill);
      break;
    case "cart":
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.95, cy - s * 0.55);
      ctx.lineTo(cx - s * 0.62, cy - s * 0.55);
      ctx.lineTo(cx - s * 0.28, cy + s * 0.28);
      ctx.lineTo(cx + s * 0.72, cy + s * 0.28);
      ctx.lineTo(cx + s * 0.92, cy - s * 0.28);
      ctx.lineTo(cx - s * 0.38, cy - s * 0.28);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx - s * 0.05, cy + s * 0.68, s * 0.16, 0, Math.PI * 2);
      paint(ctx, fill);
      ctx.beginPath();
      ctx.arc(cx + s * 0.52, cy + s * 0.68, s * 0.16, 0, Math.PI * 2);
      paint(ctx, fill);
      break;
    case "payment":
      drawPaymentBody(ctx, cx, cy, s, fill);
      break;
    case "inventory":
      ctx.beginPath();
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx + s, cy - s * 0.42);
      ctx.lineTo(cx + s, cy + s * 0.42);
      ctx.lineTo(cx, cy + s);
      ctx.lineTo(cx - s, cy + s * 0.42);
      ctx.lineTo(cx - s, cy - s * 0.42);
      ctx.closePath();
      paint(ctx, fill);
      ctx.beginPath();
      ctx.moveTo(cx - s, cy - s * 0.42);
      ctx.lineTo(cx, cy + s * 0.12);
      ctx.lineTo(cx + s, cy - s * 0.42);
      ctx.moveTo(cx, cy + s * 0.12);
      ctx.lineTo(cx, cy + s);
      ctx.stroke();
      break;
    case "cloud":
      drawCloudBody(ctx, cx, cy, s, fill);
      break;
    case "auth":
      ctx.beginPath();
      ctx.arc(cx, cy - s * 0.15, s * 0.48, Math.PI, 0);
      ctx.stroke();
      roundedRectPath(ctx, cx - s * 0.72, cy - s * 0.08, s * 1.44, s * 1.05, s * 0.16);
      paint(ctx, fill);
      ctx.beginPath();
      ctx.arc(cx, cy + s * 0.38, s * 0.12, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case "monitor":
      ctx.beginPath();
      ctx.moveTo(cx - s, cy + s * 0.7);
      ctx.lineTo(cx + s, cy + s * 0.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - s, cy + s * 0.28);
      ctx.lineTo(cx - s * 0.35, cy - s * 0.2);
      ctx.lineTo(cx + s * 0.08, cy + s * 0.18);
      ctx.lineTo(cx + s, cy - s * 0.65);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + s, cy - s * 0.65, s * 0.12, 0, Math.PI * 2);
      paint(ctx, fill);
      break;
    default:
      ctx.beginPath();
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx + s * 0.86, cy - s * 0.5);
      ctx.lineTo(cx + s * 0.86, cy + s * 0.5);
      ctx.lineTo(cx, cy + s);
      ctx.lineTo(cx - s * 0.86, cy + s * 0.5);
      ctx.lineTo(cx - s * 0.86, cy - s * 0.5);
      ctx.closePath();
      paint(ctx, fill);
      break;
  }
  ctx.restore();
}

function drawLaptop(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  fill: string | null,
): void {
  roundedRectPath(ctx, cx - s * 0.85, cy - s * 0.72, s * 1.7, s * 1.05, s * 0.1);
  paint(ctx, fill);
  ctx.beginPath();
  ctx.moveTo(cx - s, cy + s * 0.33);
  ctx.lineTo(cx - s * 1.15, cy + s * 0.75);
  ctx.lineTo(cx + s * 1.15, cy + s * 0.75);
  ctx.lineTo(cx + s, cy + s * 0.33);
  ctx.closePath();
  paint(ctx, fill);
}

function drawPhone(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  fill: string | null,
): void {
  roundedRectPath(ctx, cx - s * 0.45, cy - s, s * 0.9, s * 2, s * 0.16);
  paint(ctx, fill);
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.12, cy - s * 0.72);
  ctx.lineTo(cx + s * 0.12, cy - s * 0.72);
  ctx.stroke();
}

function drawPerson(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  fill: string | null,
): void {
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.55, s * 0.38, 0, Math.PI * 2);
  paint(ctx, fill);
  ctx.beginPath();
  ctx.arc(cx, cy + s * 0.95, s * 0.85, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
}

function drawCloudBody(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  fill: string | null,
): void {
  for (const [x, y, r] of [
    [cx - s * 0.42, cy + s * 0.12, s * 0.48],
    [cx + s * 0.38, cy + s * 0.18, s * 0.42],
    [cx, cy - s * 0.22, s * 0.58],
  ] as const) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    paint(ctx, fill);
  }
}

function drawCacheBody(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  fill: string | null,
): void {
  for (const dy of [-0.65, 0, 0.65]) {
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.95, cy + s * dy + s * 0.12);
    ctx.lineTo(cx - s * 0.45, cy + s * dy - s * 0.28);
    ctx.lineTo(cx + s * 0.95, cy + s * dy - s * 0.28);
    ctx.lineTo(cx + s * 0.45, cy + s * dy + s * 0.12);
    ctx.closePath();
    paint(ctx, fill);
  }
}

function drawDbBody(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  fill: string | null,
): void {
  ctx.beginPath();
  ctx.moveTo(cx - s, cy - s * 0.55);
  ctx.lineTo(cx - s, cy + s * 0.55);
  ctx.ellipse(cx, cy + s * 0.55, s, s * 0.32, 0, Math.PI, 0, true);
  ctx.lineTo(cx + s, cy - s * 0.55);
  ctx.ellipse(cx, cy - s * 0.55, s, s * 0.32, 0, 0, Math.PI, true);
  ctx.closePath();
  paint(ctx, fill);
  ctx.beginPath();
  ctx.ellipse(cx, cy - s * 0.55, s, s * 0.32, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawPaymentBody(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  fill: string | null,
): void {
  roundedRectPath(ctx, cx - s * 1.05, cy - s * 0.68, s * 2.1, s * 1.36, s * 0.16);
  paint(ctx, fill);
  ctx.beginPath();
  ctx.moveTo(cx - s * 1.05, cy - s * 0.18);
  ctx.lineTo(cx + s * 1.05, cy - s * 0.18);
  ctx.moveTo(cx - s * 0.6, cy + s * 0.32);
  ctx.lineTo(cx + s * 0.15, cy + s * 0.32);
  ctx.stroke();
}

function drawGear(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  fill: string | null,
): void {
  const teeth = 8;
  ctx.beginPath();
  for (let i = 0; i <= teeth; i++) {
    const a = (i / teeth) * Math.PI * 2 - Math.PI / teeth;
    const r = i % 2 === 0 ? s : s * 0.7;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  paint(ctx, fill);
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.32, 0, Math.PI * 2);
  ctx.stroke();
}
