import { scheduleFrame } from "./frame";
import type { Camera, Connector, DraftBind, Point, Shape, Stroke } from "./types";

export type Scene = {
  strokes: Stroke[];
  shapes: Shape[];
  connectors: Connector[];
  camera: Camera;
  wetStroke: Stroke | null;
  /** Predicted tip samples — wet only, never committed. */
  wetPredicted: Point[];
  draftShape: Shape | null;
  /** Live arrow bind preview. Wet only, never persisted. */
  draftBind: DraftBind | null;
  selectedIds: string[];
  marquee: { x: number; y: number; w: number; h: number } | null;
  /** Live lasso polyline in world space. Overlay only — never persisted. */
  lasso: { x: number; y: number }[] | null;
  rotateHint: { degrees: number; x: number; y: number } | null;
  /** Oriented box used while rotating so multi-select doesn't jump to an AABB. */
  rotateFrame: { cx: number; cy: number; w: number; h: number; angle: number } | null;
  /** Host id whose label is currently being edited (canvas text is hidden). */
  editingId: string | null;
  paperDirty: boolean;
  wetDirty: boolean;
};

/**
 * Mutable scene store. Never put this in React state.
 * The rAF loop is the only reader that paints.
 */
export const scene: Scene = {
  strokes: [],
  shapes: [],
  connectors: [],
  camera: { x: 0, y: 0, scale: 1 },
  wetStroke: null,
  wetPredicted: [],
  draftShape: null,
  draftBind: null,
  selectedIds: [],
  marquee: null,
  lasso: null,
  rotateHint: null,
  rotateFrame: null,
  editingId: null,
  paperDirty: true,
  wetDirty: true,
};

export function getConnectorById(id: string): Connector | undefined {
  return scene.connectors.find((c) => c.id === id);
}

export function getShapeById(id: string): Shape | undefined {
  return scene.shapes.find((s) => s.id === id);
}

let paperDirtyHook: (() => void) | null = null;

export function setPaperDirtyHook(fn: () => void): void {
  paperDirtyHook = fn;
}

export function markPaperDirty(): void {
  scene.paperDirty = true;
  paperDirtyHook?.();
  scheduleFrame();
}

export function markWetDirty(): void {
  scene.wetDirty = true;
  scheduleFrame();
}

let selectionEpoch = 0;
const selectionListeners = new Set<() => void>();
let cameraEpoch = 0;
const cameraListeners = new Set<() => void>();

export function getSelectionEpoch(): number {
  return selectionEpoch;
}

export function subscribeSelection(listener: () => void): () => void {
  selectionListeners.add(listener);
  return () => {
    selectionListeners.delete(listener);
  };
}

export function markSelectionChanged(): void {
  selectionEpoch += 1;
  for (const listener of selectionListeners) listener();
}

export function getCameraEpoch(): number {
  return cameraEpoch;
}

export function subscribeCamera(listener: () => void): () => void {
  cameraListeners.add(listener);
  return () => {
    cameraListeners.delete(listener);
  };
}

export function markCameraChanged(): void {
  cameraEpoch += 1;
  for (const listener of cameraListeners) listener();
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
