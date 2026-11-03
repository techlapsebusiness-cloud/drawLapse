import { getHistoryEpoch, redo, replaceLastOp, undo } from "./history";
import { pruneImageCache } from "./images";
import { markPaperDirty, markWetDirty, scene } from "./scene";
import { pruneSelection } from "./selection";
import type { SceneItem, Stroke } from "./types";

export function applyUndo(): boolean {
  if (!undo()) return false;
  pruneSelection();
  pruneImageCache();
  markPaperDirty();
  markWetDirty();
  return true;
}

export function applyRedo(): boolean {
  if (!redo()) return false;
  pruneSelection();
  pruneImageCache();
  markPaperDirty();
  markWetDirty();
  return true;
}

type Recognition = { original: Stroke; item: SceneItem; epoch: number };

let lastRecognition: Recognition | null = null;

/** Remember the raw stroke behind a silent shape conversion so it can be put back. */
export function noteRecognition(original: Stroke, item: SceneItem): void {
  lastRecognition = { original, item, epoch: getHistoryEpoch() };
}

/**
 * The conversion is only revertible while it is still the newest history entry —
 * any further edit makes the swap unsafe.
 */
export function pendingRecognition(): Recognition | null {
  if (!lastRecognition) return null;
  return lastRecognition.epoch === getHistoryEpoch() ? lastRecognition : null;
}

export function clearRecognition(): void {
  lastRecognition = null;
}

/** Put the raw ink back, rewriting the conversion's history entry rather than adding one. */
export function revertRecognition(): boolean {
  const entry = pendingRecognition();
  lastRecognition = null;
  if (!entry) return false;
  const { item, original } = entry;
  if (item.bucket === "shapes") {
    const i = scene.shapes.findIndex((s) => s.id === item.value.id);
    if (i >= 0) scene.shapes.splice(i, 1);
  } else if (item.bucket === "connectors") {
    const i = scene.connectors.findIndex((c) => c.id === item.value.id);
    if (i >= 0) scene.connectors.splice(i, 1);
  }
  scene.strokes.push(original);
  replaceLastOp({ type: "add", item: { bucket: "strokes", value: original } });
  pruneSelection();
  markPaperDirty();
  return true;
}
