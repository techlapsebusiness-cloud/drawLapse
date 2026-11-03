import { internShapeImages } from "./imageIntern";
import { markDocDirty } from "./persist";
import { scene } from "./scene";
import { translateConnector } from "./connectors";
import { translateShape, translateStroke } from "./shapes";
import type { SceneItem } from "./types";

export const MAX_UNDO = 500;

export type HistoryOp =
  | { type: "add"; item: SceneItem }
  | { type: "addMany"; items: SceneItem[] }
  | { type: "erase"; entries: { index: number; item: SceneItem }[] }
  | {
      type: "move";
      parts: { id: string; bucket: "shapes" | "strokes" | "connectors"; dx: number; dy: number }[];
    }
    | { type: "mutate"; before: SceneItem[]; after: SceneItem[] }
    | {
        type: "zorder";
        before: { shapes: string[]; strokes: string[]; connectors: string[] };
        after: { shapes: string[]; strokes: string[]; connectors: string[] };
      };

const undoStack: HistoryOp[] = [];
const redoStack: HistoryOp[] = [];

export function pushOp(op: HistoryOp): void {
  undoStack.push(op);
  redoStack.length = 0;
  while (undoStack.length > MAX_UNDO) undoStack.shift();
  bumpHistory();
  markDocDirty();
}

/**
 * Swap the newest undo entry for `op` without growing the stack. Used when an action
 * rewrites the result it just committed (stroke recognition revert) so the pair reads
 * as one step to the user.
 */
export function replaceLastOp(op: HistoryOp): boolean {
  if (undoStack.length === 0) return false;
  undoStack[undoStack.length - 1] = op;
  redoStack.length = 0;
  bumpHistory();
  markDocDirty();
  return true;
}

export function undoDepth(): number {
  return undoStack.length;
}

export function redoDepth(): number {
  return redoStack.length;
}

export function resetHistory(): void {
  undoStack.length = 0;
  redoStack.length = 0;
  bumpHistory();
}

export function undo(): boolean {
  const op = undoStack.pop();
  if (!op) return false;
  applyInverse(op);
  redoStack.push(op);
  bumpHistory();
  return true;
}

export function redo(): boolean {
  const op = redoStack.pop();
  if (!op) return false;
  applyForward(op);
  undoStack.push(op);
  bumpHistory();
  return true;
}

export function canUndo(): boolean {
  return undoStack.length > 0;
}

export function canRedo(): boolean {
  return redoStack.length > 0;
}

let historyEpoch = 0;
const historyListeners = new Set<() => void>();

function bumpHistory(): void {
  historyEpoch += 1;
  for (const listener of historyListeners) listener();
}

export function getHistoryEpoch(): number {
  return historyEpoch;
}

export function subscribeHistory(listener: () => void): () => void {
  historyListeners.add(listener);
  return () => {
    historyListeners.delete(listener);
  };
}

function removeItem(item: SceneItem): void {
  if (item.bucket === "strokes") {
    const i = scene.strokes.findIndex((s) => s.id === item.value.id);
    if (i >= 0) scene.strokes.splice(i, 1);
    return;
  }
  if (item.bucket === "shapes") {
    const i = scene.shapes.findIndex((s) => s.id === item.value.id);
    if (i >= 0) scene.shapes.splice(i, 1);
    return;
  }
  const i = scene.connectors.findIndex((s) => s.id === item.value.id);
  if (i >= 0) scene.connectors.splice(i, 1);
}

function restoreItem(index: number, item: SceneItem): void {
  if (item.bucket === "strokes") {
    scene.strokes.splice(Math.max(0, Math.min(index, scene.strokes.length)), 0, item.value);
    return;
  }
  if (item.bucket === "shapes") {
    scene.shapes.splice(Math.max(0, Math.min(index, scene.shapes.length)), 0, item.value);
    return;
  }
  scene.connectors.splice(
    Math.max(0, Math.min(index, scene.connectors.length)),
    0,
    item.value,
  );
}

function addItem(item: SceneItem): void {
  if (item.bucket === "strokes") scene.strokes.push(item.value);
  else if (item.bucket === "shapes") scene.shapes.push(item.value);
  else scene.connectors.push(item.value);
}

function cloneItemValue<T>(value: T): T {
  const copy = structuredClone(value);
  internShapeImages(copy);
  return copy;
}

function replaceItems(items: SceneItem[]): void {
  for (const item of items) {
    if (item.bucket === "shapes") {
      const i = scene.shapes.findIndex((s) => s.id === item.value.id);
      if (i >= 0) scene.shapes[i] = cloneItemValue(item.value);
    } else if (item.bucket === "strokes") {
      const i = scene.strokes.findIndex((s) => s.id === item.value.id);
      if (i >= 0) scene.strokes[i] = cloneItemValue(item.value);
    } else {
      const i = scene.connectors.findIndex((s) => s.id === item.value.id);
      if (i >= 0) scene.connectors[i] = cloneItemValue(item.value);
    }
  }
}

function applyMove(
  parts: { id: string; bucket: "shapes" | "strokes" | "connectors"; dx: number; dy: number }[],
): void {
  for (const part of parts) {
    if (part.bucket === "shapes") {
      const shape = scene.shapes.find((s) => s.id === part.id);
      if (shape) translateShape(shape, part.dx, part.dy);
    } else if (part.bucket === "connectors") {
      const connector = scene.connectors.find((c) => c.id === part.id);
      if (connector) translateConnector(connector, part.dx, part.dy);
    } else {
      const stroke = scene.strokes.find((s) => s.id === part.id);
      if (stroke) translateStroke(stroke, part.dx, part.dy);
    }
  }
}

function orderByIds<T extends { id: string }>(items: T[], ids: string[]): T[] {
  const map = new Map(items.map((item) => [item.id, item]));
  const next: T[] = [];
  for (const id of ids) {
    const item = map.get(id);
    if (item) next.push(item);
  }
  for (const item of items) {
    if (!ids.includes(item.id)) next.push(item);
  }
  return next;
}

function applyZ(ids: { shapes: string[]; strokes: string[]; connectors: string[] }): void {
  scene.shapes = orderByIds(scene.shapes, ids.shapes);
  scene.strokes = orderByIds(scene.strokes, ids.strokes);
  scene.connectors = orderByIds(scene.connectors, ids.connectors);
}

function applyForward(op: HistoryOp): void {
  if (op.type === "add") {
    addItem(op.item);
    return;
  }
  if (op.type === "addMany") {
    for (const item of op.items) addItem(item);
    return;
  }
  if (op.type === "move") {
    applyMove(op.parts);
    return;
  }
  if (op.type === "mutate") {
    replaceItems(op.after);
    return;
  }
  if (op.type === "zorder") {
    applyZ(op.after);
    return;
  }
  for (let i = op.entries.length - 1; i >= 0; i--) {
    const entry = op.entries[i];
    if (entry) removeItem(entry.item);
  }
}

function applyInverse(op: HistoryOp): void {
  if (op.type === "add") {
    removeItem(op.item);
    return;
  }
  if (op.type === "addMany") {
    for (let i = op.items.length - 1; i >= 0; i--) {
      const item = op.items[i];
      if (item) removeItem(item);
    }
    return;
  }
  if (op.type === "move") {
    applyMove(op.parts.map((p) => ({ ...p, dx: -p.dx, dy: -p.dy })));
    return;
  }
  if (op.type === "mutate") {
    replaceItems(op.before);
    return;
  }
  if (op.type === "zorder") {
    applyZ(op.before);
    return;
  }
  for (let i = op.entries.length - 1; i >= 0; i--) {
    const entry = op.entries[i];
    if (entry) restoreItem(entry.index, entry.item);
  }
}
