import type { WorldPt } from "./coords";
import { distanceToStroke } from "./ink";
import type { Item, Stroke } from "./scene";

/** Eraser reach in screen px; converted to world units by the caller's zoom. */
export const ERASER_PX = 8;

/** Whole strokes only: a hit deletes the stroke, it never cuts pixels out of it. */
export function strokeHit(stroke: Stroke, p: WorldPt, radius: number): boolean {
  return distanceToStroke(p, stroke.pts) <= radius + stroke.size / 2;
}

/** Strokes touched by an eraser moving from `from` to `to`, sampled so fast swipes do not skip. */
export function hitsAlong(items: readonly Item[], from: WorldPt, to: WorldPt, radius: number, skip: ReadonlySet<Item>): Stroke[] {
  const len = Math.hypot(to.x - from.x, to.y - from.y);
  const steps = Math.max(1, Math.ceil(len / Math.max(radius * 0.5, 1e-6)));
  const hits: Stroke[] = [];
  for (const item of items) {
    if (item.type !== "stroke" || skip.has(item)) continue;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const p = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t } as WorldPt;
      if (strokeHit(item, p, radius)) {
        hits.push(item);
        break;
      }
    }
  }
  return hits;
}

export function topmostHit(items: readonly Item[], p: WorldPt, radius: number): Stroke | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i]!;
    if (item.type === "stroke" && strokeHit(item, p, radius)) return item;
  }
  return null;
}
