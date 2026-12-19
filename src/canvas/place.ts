import type { Placeable } from "./catalog";
import { placeOrigin } from "./catalog";
import { screenPt, toWorld, type WorldPt } from "./coords";
import { getScene } from "./doc";
import { openEditor } from "./editor";
import { commit } from "./history";
import type { Node } from "./scene";

function newId(): string {
  if (typeof crypto.randomUUID === "function" && globalThis.isSecureContext) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (n) => n.toString(16).padStart(2, "0")).join("");
}

const placed = new Set<(node: Node) => void>();

export function subscribePlaced(listener: (node: Node) => void): () => void {
  placed.add(listener);
  return () => placed.delete(listener);
}

/** World point under a client coordinate, when it lands inside the canvas. */
export function worldOnCanvas(clientX: number, clientY: number, host: HTMLElement): WorldPt | null {
  const rect = host.getBoundingClientRect();
  if (clientX < rect.left || clientY < rect.top || clientX > rect.right || clientY > rect.bottom) return null;
  return toWorld(screenPt(clientX - rect.left, clientY - rect.top), getScene().viewport);
}

/**
 * Places a chip centred on the world point and opens the editor.
 * A Basic shape starts on the title. Every other kind starts on the detail.
 */
export function placeChip(chip: Placeable, x: number, y: number): Node {
  const origin = placeOrigin(x, y);
  const node: Node = {
    type: "node",
    id: newId(),
    x: origin.x,
    y: origin.y,
    kind: chip.kind,
    icon: chip.icon,
    title: chip.title,
    detail: "",
  };
  commit({ kind: "add", entries: [{ item: node, index: getScene().items.length }] });
  openEditor(node.id, node.kind === "basic" ? "title" : "detail");
  for (const listener of placed) listener(node);
  return node;
}
