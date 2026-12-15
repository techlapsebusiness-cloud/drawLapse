import { NODE_H, NODE_W } from "./theme";
import type { Shape, Vec2 } from "./types";

/** Every architecture node shares this world size. */
export const ARCH_STAMP_W = NODE_W;
export const ARCH_STAMP_H = NODE_H;
export const SNAP_GRID = 8;

export function isArchShape(shape: Shape): boolean {
  return shape.kind === "stamp" && shape.stampStyle === "arch";
}

export function snapThresholdWorld(scale: number): number {
  const zoom = Math.max(0.05, scale);
  return Math.max(3, 5 / zoom);
}

export function snapScalar(n: number, scale: number, bypass: boolean): number {
  if (bypass) return n;
  const snapped = Math.round(n / SNAP_GRID) * SNAP_GRID;
  return Math.abs(snapped - n) <= snapThresholdWorld(scale) ? snapped : n;
}

export function shapeOrigin(shape: Shape): Vec2 | null {
  if (shape.kind === "arrow" || shape.kind === "circle") return null;
  if (!("x" in shape) || !("y" in shape)) return null;
  return { x: shape.x, y: shape.y };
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
