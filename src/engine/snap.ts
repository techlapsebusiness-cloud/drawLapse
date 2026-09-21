import { GRID_SPACING } from "./types";
import type { Shape, Vec2 } from "./types";

/** Four grid cells wide, three tall — every Arch stamp shares this world size. */
export const ARCH_STAMP_W = GRID_SPACING * 4;
export const ARCH_STAMP_H = GRID_SPACING * 3;

export function isArchShape(shape: Shape): boolean {
  return shape.kind === "stamp" && shape.stampStyle === "arch";
}

export function snapThresholdWorld(scale: number): number {
  const zoom = Math.max(0.05, scale);
  return Math.min(GRID_SPACING * 0.55, Math.max(6, 14 / zoom));
}

export function snapScalar(n: number, scale: number, bypass: boolean): number {
  if (bypass) return n;
  const snapped = Math.round(n / GRID_SPACING) * GRID_SPACING;
  return Math.abs(snapped - n) <= snapThresholdWorld(scale) ? snapped : n;
}

export function snapPoint(x: number, y: number, scale: number, bypass: boolean): Vec2 {
  return { x: snapScalar(x, scale, bypass), y: snapScalar(y, scale, bypass) };
}

export function archStampOrigin(shape: Shape): Vec2 | null {
  if (!isArchShape(shape) || !("x" in shape)) return null;
  return { x: shape.x, y: shape.y };
}

export function snapMoveFromOrigin(
  origin: Vec2,
  rawDx: number,
  rawDy: number,
  scale: number,
  bypass: boolean,
): Vec2 {
  const next = snapPoint(origin.x + rawDx, origin.y + rawDy, scale, bypass);
  return { x: next.x - origin.x, y: next.y - origin.y };
}
