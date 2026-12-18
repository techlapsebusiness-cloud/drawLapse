import type { Viewport } from "./coords";

export type BgPattern = "none" | "dots" | "grid" | "lines";

/** Below this many screen px the pattern doubles its spacing instead of turning to mush. */
const MIN_TILE_PX = 9;
/** Dot radius in CSS px at zoom 1. Export draws this in world units, then scales the bitmap. */
export const PATTERN_DOT_R = 1.1;
/** Line or dot alpha at 100% contrast. */
export const PATTERN_MAX_ALPHA = 0.42;

export type BgStyle = { image: string; size: string; position: string };

function rgba(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha.toFixed(3)})`;
}

/** One SVG tile `tile` CSS px square. Dots sit at the tile centre; lines on its top and left edges. */
export function patternTile(pattern: BgPattern, tile: number, color: string): string {
  if (pattern === "none") return "none";
  const t = tile.toFixed(2);
  const body =
    pattern === "dots"
      ? `<circle cx="${(tile / 2).toFixed(2)}" cy="${(tile / 2).toFixed(2)}" r="${PATTERN_DOT_R}" fill="${color}"/>`
      : `<path d="M0 0.5H${t}${pattern === "grid" ? `M0.5 0V${t}` : ""}" stroke="${color}" stroke-width="1" fill="none"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${t}" height="${t}">${body}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/**
 * The paper pattern as a CSS background for the canvas host: world-anchored, so it pans and
 * zooms with the strokes, drawn by the compositor, and never a third canvas layer.
 * `gap` is in world units; dots and lines stay 1 screen px.
 */
export function backgroundFor(pattern: BgPattern, gap: number, contrast: number, ink: string, v: Viewport): BgStyle {
  if (pattern === "none") return { image: "none", size: "auto", position: "0 0" };
  let tile = gap * v.zoom;
  while (tile < MIN_TILE_PX) tile *= 2;
  const ox = -v.x * v.zoom - (pattern === "dots" ? tile / 2 : 0);
  const oy = -v.y * v.zoom - (pattern === "dots" ? tile / 2 : 0);
  return {
    image: patternTile(pattern, tile, patternColor(ink, contrast)),
    size: `${tile.toFixed(2)}px ${tile.toFixed(2)}px`,
    position: `${ox.toFixed(2)}px ${oy.toFixed(2)}px`,
  };
}

/** World spacing of the pattern at zoom 1. Below 9px the tile doubles, matching the screen. */
export function patternSpacing(gap: number): number {
  let tile = gap;
  while (tile < MIN_TILE_PX) tile *= 2;
  return tile;
}

/** Pattern ink at the canvas contrast. The same string the screen paints. */
export function patternColor(ink: string, contrast: number): string {
  return rgba(ink, PATTERN_MAX_ALPHA * contrast);
}
