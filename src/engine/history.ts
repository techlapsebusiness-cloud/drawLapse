import { scene } from "./scene";
import type { Stroke } from "./types";

export type HistoryOp =
  | { type: "add"; stroke: Stroke }
  | { type: "erase"; entries: { index: number; stroke: Stroke }[] };

const undoStack: HistoryOp[] = [];
const redoStack: HistoryOp[] = [];

export function pushOp(op: HistoryOp): void {
  undoStack.push(op);
  redoStack.length = 0;
}

export function undo(): boolean {
  const op = undoStack.pop();
  if (!op) return false;
  applyInverse(op);
  redoStack.push(op);
  return true;
}

export function redo(): boolean {
  const op = redoStack.pop();
  if (!op) return false;
  applyForward(op);
  undoStack.push(op);
  return true;
}

function applyForward(op: HistoryOp): void {
  if (op.type === "add") {
    scene.strokes.push(op.stroke);
    return;
  }
  for (let i = op.entries.length - 1; i >= 0; i--) {
    const entry = op.entries[i];
    if (!entry) continue;
    const found = scene.strokes.findIndex((s) => s.id === entry.stroke.id);
    if (found >= 0) scene.strokes.splice(found, 1);
  }
}

function applyInverse(op: HistoryOp): void {
  if (op.type === "add") {
    const found = scene.strokes.findIndex((s) => s.id === op.stroke.id);
    if (found >= 0) scene.strokes.splice(found, 1);
    return;
  }
  // Indices were recorded at the moment of each removal.
  for (let i = op.entries.length - 1; i >= 0; i--) {
    const entry = op.entries[i];
    if (!entry) continue;
    const index = Math.max(0, Math.min(entry.index, scene.strokes.length));
    scene.strokes.splice(index, 0, entry.stroke);
  }
}
