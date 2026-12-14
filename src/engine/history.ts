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

function cloneSceneItem(item: SceneItem): SceneItem {
  if (item.bucket === "shapes") return { bucket: "shapes", value: cloneItemValue(item.value) };
  if (item.bucket === "strokes") return { bucket: "strokes", value: cloneItemValue(item.value) };
  return { bucket: "connectors", value: cloneItemValue(item.value) };
}

function indexOfItem(item: SceneItem): number {
  if (item.bucket === "shapes") return scene.shapes.findIndex((s) => s.id === item.value.id);
  if (item.bucket === "strokes") return scene.strokes.findIndex((s) => s.id === item.value.id);
  return scene.connectors.findIndex((s) => s.id === item.value.id);
}

function replaceInPlace(item: SceneItem): void {
  const copy = cloneSceneItem(item);
  if (copy.bucket === "shapes") {
    const i = scene.shapes.findIndex((s) => s.id === copy.value.id);
    if (i >= 0) scene.shapes[i] = copy.value;
    return;
  }
  if (copy.bucket === "strokes") {
    const i = scene.strokes.findIndex((s) => s.id === copy.value.id);
    if (i >= 0) scene.strokes[i] = copy.value;
    return;
  }
  const i = scene.connectors.findIndex((s) => s.id === copy.value.id);
  if (i >= 0) scene.connectors[i] = copy.value;
}

/** Apply a mutate by writing `to`, including when items were replaced with new ids (part-erase). */
function applyMutate(from: SceneItem[], to: SceneItem[]): void {
  const fromIds = new Set(from.map((item) => item.value.id));
  const toIds = new Set(to.map((item) => item.value.id));
  const insertAt: Record<SceneItem["bucket"], number> = {
    shapes: Number.POSITIVE_INFINITY,
    strokes: Number.POSITIVE_INFINITY,
    connectors: Number.POSITIVE_INFINITY,
  };
  for (const item of to) {
    if (fromIds.has(item.value.id)) replaceInPlace(item);
  }
  for (const item of from) {
    if (toIds.has(item.value.id)) continue;
    const index = indexOfItem(item);
    if (index >= 0) insertAt[item.bucket] = Math.min(insertAt[item.bucket], index);
    removeItem(item);
  }
  for (const item of to) {
    if (fromIds.has(item.value.id)) continue;
    const at = Number.isFinite(insertAt[item.bucket])
      ? insertAt[item.bucket]
      : item.bucket === "shapes"
        ? scene.shapes.length
        : item.bucket === "strokes"
          ? scene.strokes.length
          : scene.connectors.length;
    restoreItem(at, cloneSceneItem(item));
    insertAt[item.bucket] = at + 1;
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
    applyMutate(op.before, op.after);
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
    // #region agent log
    fetch("http://127.0.0.1:7492/ingest/a1c36740-69e3-4ac3-bc50-342eb97292c8",{method:"POST",headers:{"Content-Type":"application/json","X-Debug-Session-Id":"3bf319"},body:JSON.stringify({sessionId:"3bf319",runId:"pre-fix",hypothesisId:"A",location:"history.ts:applyInverse",message:"mutate undo replace by id",data:{beforeIds:op.before.map((item)=>item.value.id),afterIds:op.after.map((item)=>item.value.id),sceneStrokeIds:scene.strokes.map((s)=>s.id),sceneShapeIds:scene.shapes.map((s)=>s.id),matchedBefore:op.before.filter((item)=>item.bucket==="strokes"?scene.strokes.some((s)=>s.id===item.value.id):item.bucket==="shapes"?scene.shapes.some((s)=>s.id===item.value.id):scene.connectors.some((c)=>c.id===item.value.id)).length},timestamp:Date.now()})}).catch(()=>{});
    // #endregion
    applyMutate(op.after, op.before);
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
