import { getScene } from "./doc";
import { setDiagramSelection, diagramSelection } from "./diagramSel";
import { commit } from "./history";
import type { Edge, EdgeStyle, Item, Node } from "./scene";

const OFFSET = 24;

function newId(): string {
  if (typeof crypto.randomUUID === "function" && globalThis.isSecureContext) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (n) => n.toString(16).padStart(2, "0")).join("");
}

function selectedNodes(): Node[] {
  const ids = new Set(diagramSelection().nodes);
  return getScene().items.filter((item): item is Node => item.type === "node" && ids.has(item.id));
}

/** Copies the selected nodes, and any connector whose both ends are selected, 24px down and right. */
export function duplicateSelection(): void {
  const nodes = selectedNodes();
  if (nodes.length === 0) return;
  const ids = new Map(nodes.map((node) => [node.id, newId()]));
  const copies: Item[] = nodes.map((node) => ({
    ...node,
    id: ids.get(node.id)!,
    x: node.x + OFFSET,
    y: node.y + OFFSET,
  }));
  for (const item of getScene().items) {
    if (item.type !== "edge") continue;
    const from = ids.get(item.from);
    const to = ids.get(item.to);
    if (!from || !to) continue;
    copies.push({ ...item, id: newId(), from, to });
  }
  const index = getScene().items.length;
  commit({ kind: "add", entries: copies.map((item, i) => ({ item, index: index + i })) });
  setDiagramSelection(
    copies.filter((item) => item.type === "node").map((item) => item.id),
    null,
  );
}

/** Sets every selected node's x to the leftmost selected x. One move entry. */
export function alignSelection(): void {
  const nodes = selectedNodes();
  if (nodes.length < 2) return;
  const left = Math.min(...nodes.map((node) => node.x));
  const entries = nodes.flatMap((node) =>
    node.x === left ? [] : [{ id: node.id, fromX: node.x, fromY: node.y, toX: left, toY: node.y }],
  );
  if (entries.length === 0) return;
  commit({ kind: "move", entries });
}

/**
 * Removes the selection. A node takes every connector attached to it.
 * The node and those connectors are one undo entry.
 */
export function deleteSelection(): void {
  const { nodes, edge } = diagramSelection();
  const nodeSet = new Set(nodes);
  const items = getScene().items;
  const entries: { item: Item; index: number }[] = [];
  items.forEach((item, index) => {
    if (item.type === "node" && nodeSet.has(item.id)) entries.push({ item, index });
    else if (item.type === "edge" && (item.id === edge || nodeSet.has(item.from) || nodeSet.has(item.to))) entries.push({ item, index });
  });
  if (entries.length === 0) return;
  commit({ kind: "remove", entries });
  setDiagramSelection([], null);
}

export function setEdgeStyle(style: EdgeStyle): void {
  const id = diagramSelection().edge;
  const item = id ? getScene().items.find((entry) => entry.id === id) : undefined;
  if (item?.type !== "edge" || item.style === style) return;
  commit({ kind: "style", id: item.id, from: item.style, to: style });
}

export function selectedEdge(): Edge | null {
  const id = diagramSelection().edge;
  const item = id ? getScene().items.find((entry) => entry.id === id) : undefined;
  return item?.type === "edge" ? item : null;
}
