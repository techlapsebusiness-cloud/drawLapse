import type { Camera, Stroke } from "./types";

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
