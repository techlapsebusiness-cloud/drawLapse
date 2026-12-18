import { getScene, insertItem, notifyDoc, removeItemAt, touchScene } from "./doc";
import type { Item } from "./scene";

/** Inverse-operation commands. One entry per gesture; never a scene snapshot. */
export type Command =
  | { kind: "add"; item: Item; index: number }
  | { kind: "remove"; entries: readonly { item: Item; index: number }[] }
  | { kind: "move"; entries: readonly { id: string; fromX: number; fromY: number; toX: number; toY: number }[] };

const undoStack: Command[] = [];
const redoStack: Command[] = [];
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function subscribeHistory(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function place(id: string, x: number, y: number): void {
  const item = getScene().items.find((entry) => entry.id === id);
  if (item?.type !== "node") return;
  item.x = x;
  item.y = y;
}

function apply(cmd: Command): void {
  if (cmd.kind === "add") {
    insertItem(cmd.item, cmd.index);
    return;
  }
  if (cmd.kind === "move") {
    for (const entry of cmd.entries) place(entry.id, entry.toX, entry.toY);
    return;
  }
  for (let i = cmd.entries.length - 1; i >= 0; i--) removeItemAt(cmd.entries[i]!.index);
}

function revert(cmd: Command): void {
  if (cmd.kind === "add") {
    removeItemAt(cmd.index);
    return;
  }
  if (cmd.kind === "move") {
    for (const entry of cmd.entries) place(entry.id, entry.fromX, entry.fromY);
    return;
  }
  for (const entry of cmd.entries) insertItem(entry.item, entry.index);
}

/**
 * Applies `cmd` and records it. A single appended stroke reports "append" so the
 * paper layer, which has already drawn it, skips the full redraw.
 */
export function commit(cmd: Command): void {
  apply(cmd);
  undoStack.push(cmd);
  redoStack.length = 0;
  touchScene();
  notifyDoc(cmd.kind === "add" ? "append" : "items");
  emit();
}

export function undo(): boolean {
  const cmd = undoStack.pop();
  if (!cmd) return false;
  revert(cmd);
  redoStack.push(cmd);
  touchScene();
  notifyDoc("items");
  emit();
  return true;
}

export function redo(): boolean {
  const cmd = redoStack.pop();
  if (!cmd) return false;
  apply(cmd);
  undoStack.push(cmd);
  touchScene();
  notifyDoc("items");
  emit();
  return true;
}

export function canUndo(): boolean {
  return undoStack.length > 0;
}

export function canRedo(): boolean {
  return redoStack.length > 0;
}

export function clearHistory(): void {
  undoStack.length = 0;
  redoStack.length = 0;
  emit();
}
