import { getScene, insertItem, notifyDoc, removeItemAt, touchScene } from "./doc";
import { forgetEncoding } from "./scene";
import type { EdgeStyle, Item } from "./scene";

/** Inverse-operation commands. One entry per gesture; never a scene snapshot. */
export type Command =
  | { kind: "add"; entries: readonly { item: Item; index: number }[] }
  | { kind: "remove"; entries: readonly { item: Item; index: number }[] }
  | { kind: "move"; entries: readonly { id: string; fromX: number; fromY: number; toX: number; toY: number }[] }
  | { kind: "text"; id: string; fromTitle: string; fromDetail: string; toTitle: string; toDetail: string }
  | { kind: "label"; id: string; from: string; to: string }
  | { kind: "style"; id: string; from: EdgeStyle; to: EdgeStyle };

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
  forgetEncoding(item);
}

function writeText(id: string, title: string, detail: string): void {
  const item = getScene().items.find((entry) => entry.id === id);
  if (item?.type !== "node") return;
  item.title = title;
  item.detail = detail;
  forgetEncoding(item);
}

function writeLabel(id: string, label: string): void {
  const item = getScene().items.find((entry) => entry.id === id);
  if (item?.type !== "edge") return;
  item.label = label;
  forgetEncoding(item);
}

function writeStyle(id: string, style: EdgeStyle): void {
  const item = getScene().items.find((entry) => entry.id === id);
  if (item?.type !== "edge") return;
  item.style = style;
  forgetEncoding(item);
}

function apply(cmd: Command): void {
  if (cmd.kind === "text") {
    writeText(cmd.id, cmd.toTitle, cmd.toDetail);
    return;
  }
  if (cmd.kind === "label") {
    writeLabel(cmd.id, cmd.to);
    return;
  }
  if (cmd.kind === "style") {
    writeStyle(cmd.id, cmd.to);
    return;
  }
  if (cmd.kind === "add") {
    const entries = [...cmd.entries].sort((a, b) => a.index - b.index);
    for (const entry of entries) insertItem(entry.item, entry.index);
    return;
  }
  if (cmd.kind === "move") {
    for (const entry of cmd.entries) place(entry.id, entry.toX, entry.toY);
    return;
  }
  for (let i = cmd.entries.length - 1; i >= 0; i--) removeItemAt(cmd.entries[i]!.index);
}

function revert(cmd: Command): void {
  if (cmd.kind === "text") {
    writeText(cmd.id, cmd.fromTitle, cmd.fromDetail);
    return;
  }
  if (cmd.kind === "label") {
    writeLabel(cmd.id, cmd.from);
    return;
  }
  if (cmd.kind === "style") {
    writeStyle(cmd.id, cmd.from);
    return;
  }
  if (cmd.kind === "add") {
    const entries = [...cmd.entries].sort((a, b) => b.index - a.index);
    for (const entry of entries) removeItemAt(entry.index);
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
  const stroke = cmd.kind === "add" && cmd.entries.length === 1 && cmd.entries[0]?.item.type === "stroke";
  notifyDoc(stroke ? "append" : "items");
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
