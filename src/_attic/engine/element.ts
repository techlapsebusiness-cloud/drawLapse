import type { Connector, Shape, Stroke } from "./types";

export type StyledItem = Shape | Stroke | Connector;

export function opacityOf(item: StyledItem): number {
  const value = item.opacity;
  if (value == null || !Number.isFinite(value)) return 1;
  return Math.min(1, Math.max(0, value));
}

export function isLocked(item: StyledItem): boolean {
  return item.locked === true;
}

export function stepOf(item: StyledItem): number {
  const value = item.step;
  if (value == null || !Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}
