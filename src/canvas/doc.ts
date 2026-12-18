import type { Viewport } from "./coords";
import { commitName, emptyScene, type Item, type Scene } from "./scene";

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

let interacting = false;

/** True while a pointer gesture is on the canvas. Background work waits for it to end. */
export function isInteracting(): boolean {
  return interacting;
}

export function setInteracting(value: boolean): void {
  interacting = value;
}

export function loadDoc(next: Scene): void {
  scene = next;
  notifyDoc("load");
}

/** A rename or a stroke. Viewport pans do not count as a modification. */
export function touchScene(now = Date.now()): void {
  scene.updatedAt = now;
}

export function renameScene(name: string): void {
  scene.name = commitName(name, scene.createdAt);
  touchScene();
  notifyDoc("items");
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
