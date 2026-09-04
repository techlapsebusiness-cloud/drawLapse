import type { Camera, Point, Stroke } from "./types";

export type Scene = {
  strokes: Stroke[];
  camera: Camera;
  wetStroke: Stroke | null;
  paperDirty: boolean;
  wetDirty: boolean;
};

/**
 * Mutable scene store. Never put this in React state.
 * The rAF loop is the only reader that paints.
 */
export const scene: Scene = {
  strokes: [],
  camera: { x: 0, y: 0, scale: 1 },
  wetStroke: null,
  paperDirty: true,
  wetDirty: true,
};

export function markPaperDirty(): void {
  scene.paperDirty = true;
}

export function markWetDirty(): void {
  scene.wetDirty = true;
}

export function computeBbox(
  points: readonly Point[],
  pad: number,
): [number, number, number, number] {
  if (points.length === 0) return [0, 0, 0, 0];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    if (point.x < minX) minX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.x > maxX) maxX = point.x;
    if (point.y > maxY) maxY = point.y;
  }
  return [minX - pad, minY - pad, maxX + pad, maxY + pad];
}

export function newStrokeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `s-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
