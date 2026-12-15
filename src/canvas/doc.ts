import type { Viewport } from "./coords";
import { emptyScene, type Item, type Scene } from "./scene";

export type DocChange = "items" | "append" | "viewport" | "load";

let scene: Scene = emptyScene();
const listeners = new Set<(change: DocChange) => void>();

export function getScene(): Scene {
  return scene;
}

export function subscribeDoc(listener: (change: DocChange) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notifyDoc(change: DocChange): void {
  for (const listener of listeners) listener(change);
}

export function loadDoc(next: Scene): void {
  scene = next;
  notifyDoc("load");
}

export function setViewport(viewport: Viewport): void {
  scene.viewport = viewport;
  notifyDoc("viewport");
}

export function insertItem(item: Item, index: number): void {
  scene.items.splice(index, 0, item);
}

export function removeItemAt(index: number): Item | undefined {
  return scene.items.splice(index, 1)[0];
}
