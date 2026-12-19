/** Diagram selection and the gestures that hide the selection toolbar. */
export type DiagramSelection = {
  nodes: readonly string[];
  edge: string | null;
};

export type DiagramChrome = {
  dragging: boolean;
  marquee: boolean;
  connecting: boolean;
};

let selection: DiagramSelection = { nodes: [], edge: null };
let chrome: DiagramChrome = { dragging: false, marquee: false, connecting: false };
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function diagramSelection(): DiagramSelection {
  return selection;
}

export function diagramChrome(): DiagramChrome {
  return chrome;
}

export function subscribeDiagram(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setDiagramSelection(nodes: readonly string[], edge: string | null): void {
  const sameNodes = nodes.length === selection.nodes.length && nodes.every((id, i) => id === selection.nodes[i]);
  if (sameNodes && edge === selection.edge) return;
  selection = { nodes: [...nodes], edge };
  emit();
}

export function setDiagramChrome(next: DiagramChrome): void {
  if (next.dragging === chrome.dragging && next.marquee === chrome.marquee && next.connecting === chrome.connecting) return;
  chrome = next;
  emit();
}
