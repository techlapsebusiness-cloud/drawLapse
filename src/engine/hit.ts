import type { Stroke } from "./types";

export function distPointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - ax, py - ay);
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function hitTestStroke(
  stroke: Stroke,
  x: number,
  y: number,
  extra = 0,
): boolean {
  const pad = stroke.size / 2 + extra;
  const [minX, minY, maxX, maxY] = stroke.bbox;
  if (x < minX - extra || y < minY - extra || x > maxX + extra || y > maxY + extra) {
    return false;
  }

  const pts = stroke.points;
  if (pts.length === 0) return false;
  if (pts.length === 1) {
    const only = pts[0];
    return only !== undefined && Math.hypot(x - only.x, y - only.y) <= pad;
  }

  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (!a || !b) continue;
    if (distPointToSegment(x, y, a.x, a.y, b.x, b.y) <= pad) return true;
  }
  return false;
}

/** Top-most hit, or -1. */
export function hitTestStrokes(
  strokes: readonly Stroke[],
  x: number,
  y: number,
  extra = 0,
): number {
  for (let i = strokes.length - 1; i >= 0; i--) {
    const stroke = strokes[i];
    if (stroke && hitTestStroke(stroke, x, y, extra)) return i;
  }
  return -1;
}
