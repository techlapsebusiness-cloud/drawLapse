import type { Side } from "./route";

/** A port drop on empty canvas, waiting for a shape. World coordinates. */
export type QuickAdd = {
  x: number;
  y: number;
  fromId: string;
  fromSide: Side;
};

let current: QuickAdd | null = null;
const listeners = new Set<() => void>();

export function getQuickAdd(): QuickAdd | null {
  return current;
}

export function subscribeQuickAdd(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setQuickAdd(next: QuickAdd | null): void {
  current = next;
  for (const listener of listeners) listener();
}
