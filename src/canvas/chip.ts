import { ICONS, ICON_STROKE, type IconName } from "../assets/icons/icons";
import { KINDS, NODE_H, NODE_W, type Kind, type Node } from "./scene";

/** Offsets inside the 192×30 chip. They are world units, so the view transform scales them. */
export const SWATCH = 6;
export const SWATCH_X = 10;
export const ICON = 13;
export const ICON_X = 24;
export const TITLE_X = 44;
export const TITLE_SIZE = 11;
export const DETAIL_SIZE = 9;
/** Glyph middle when a detail sits underneath. */
const TITLE_HIGH = 11;
/** Glyph middle of the detail line. */
const DETAIL_Y = 22;
const TEXT_PAD = 8;

export type ChipPalette = {
  line: string;
  ink: string;
  muted: string;
  paper: string;
  wire: string;
  wire2: string;
  kind: Record<Kind, string>;
};

const KIND_FALLBACK: Record<Kind, string> = {
  basic: "#8a8478",
  client: "#7d9a6a",
  edge: "#c4a15a",
  compute: "#6e8caf",
  data: "#8b7cb8",
  cache: "#c47a64",
  msg: "#5fa8a0",
};

function cssVar(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

/** Border, ink and kind colours for one paint. Read once per frame, not per node. */
export function chipPalette(): ChipPalette {
  const kind = {} as Record<Kind, string>;
  for (const name of KINDS) kind[name] = cssVar(`--c-${name}`, KIND_FALLBACK[name]);
  return {
    line: cssVar("--line-2", "#4a4741"),
    ink: cssVar("--ink", "#f0ece4"),
    muted: cssVar("--muted", "#a39e93"),
    paper: cssVar("--paper", "#1a1916"),
    wire: cssVar("--wire", "#a39e93"),
    wire2: cssVar("--wire-2", "#7d7870"),
    kind,
  };
}

/** Theme colours for export, independent of the live UI theme. */
export function chipPaletteFor(theme: "night" | "paper"): ChipPalette {
  const kind = { ...KIND_FALLBACK };
  if (theme === "paper") {
    return { line: "#c9c4ba", ink: "#1e1e1e", muted: "#6f6b63", paper: "#f7f5f0", wire: "#5e5a54", wire2: "#8a8478", kind };
  }
  return { line: "#4a4741", ink: "#f0ece4", muted: "#a39e93", paper: "#1a1916", wire: "#a39e93", wire2: "#7d7870", kind };
}

export function hasDetail(node: Node): boolean {
  return node.detail.trim().length > 0;
}

/** No icon: the title starts where the icon would have. An icon reserves that cell. */
export function chipTitleX(node: Node): number {
  return node.x + (node.icon === null ? ICON_X : TITLE_X);
}

/** No detail: the title is centred in the chip. A detail holds it on the top line. */
export function chipTitleY(node: Node): number {
  return node.y + (hasDetail(node) ? TITLE_HIGH : NODE_H / 2);
}

export function chipDetailY(node: Node): number | null {
  return hasDetail(node) ? node.y + DETAIL_Y : null;
}

export function chipSwatch(node: Node): { x: number; y: number; s: number } {
  return { x: node.x + SWATCH_X, y: node.y + (NODE_H - SWATCH) / 2, s: SWATCH };
}

export function chipIconBox(node: Node): { x: number; y: number; s: number } | null {
  if (node.icon === null) return null;
  return { x: node.x + ICON_X, y: node.y + (NODE_H - ICON) / 2, s: ICON };
}

export function chipTextWidth(node: Node): number {
  return node.x + NODE_W - TEXT_PAD - chipTitleX(node);
}

function iconPath(key: string): string | null {
  if (Object.prototype.hasOwnProperty.call(ICONS, key)) return ICONS[key as IconName];
  return null;
}

function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let next = text;
  while (next.length > 1 && ctx.measureText(`${next}…`).width > max) next = next.slice(0, -1);
  return next.length > 0 ? `${next}…` : "";
}

/** Square chip. No fill. Positions come from the layout helpers, in world units. */
export function drawChip(ctx: CanvasRenderingContext2D, node: Node, palette: ChipPalette): void {
  const swatch = chipSwatch(node);
  const icon = chipIconBox(node);
  const titleX = chipTitleX(node);
  const titleY = chipTitleY(node);
  const detailY = chipDetailY(node);
  const accent = palette.kind[node.kind];
  ctx.save();
  ctx.lineWidth = 1;
  ctx.lineJoin = "miter";
  ctx.setLineDash([]);
  ctx.strokeStyle = palette.line;
  ctx.strokeRect(node.x, node.y, NODE_W, NODE_H);
  ctx.fillStyle = accent;
  ctx.fillRect(swatch.x, swatch.y, swatch.s, swatch.s);
  ctx.beginPath();
  ctx.rect(node.x, node.y, NODE_W, NODE_H);
  ctx.clip();
  if (icon && node.icon) {
    const path = iconPath(node.icon);
    if (path) {
      ctx.save();
      ctx.translate(icon.x, icon.y);
      ctx.scale(icon.s / 24, icon.s / 24);
      ctx.strokeStyle = accent;
      ctx.lineWidth = ICON_STROKE;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke(new Path2D(path));
      ctx.restore();
    }
  }
  const max = chipTextWidth(node);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = `500 ${TITLE_SIZE}px "IBM Plex Sans", ui-sans-serif, sans-serif`;
  ctx.fillStyle = palette.ink;
  ctx.fillText(fit(ctx, node.title, max), titleX, titleY);
  if (detailY !== null) {
    ctx.font = `${DETAIL_SIZE}px "IBM Plex Mono", ui-monospace, monospace`;
    ctx.fillStyle = palette.muted;
    ctx.fillText(fit(ctx, node.detail.trim(), max), titleX, detailY);
  }
  ctx.restore();
}
