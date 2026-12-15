import { markPaperDirty, scene } from "./scene";
import type { Connector } from "./types";

const MAX_DEPTH = 64;
const OFF_OPACITY = 0.6;
const OFF_PARTICLE_SCALE = 0.6;
const WASH = "rgba(105, 101, 219, 0.07)";

export type PathFocusOrigin = { kind: "shape" | "connector"; id: string };

export type PathFocusSets = {
  shapes: ReadonlySet<string>;
  connectors: ReadonlySet<string>;
};

type Edge = { from: string; to: string; id: string };

let origin: PathFocusOrigin | null = null;
let explicit: PathFocusSets | null = null;
let drawSets: PathFocusSets | null = null;
const listeners = new Set<() => void>();

export const PATH_FOCUS_OFF_OPACITY = OFF_OPACITY;
export const PATH_FOCUS_PARTICLE_SCALE = OFF_PARTICLE_SCALE;
export const PATH_FOCUS_WASH = WASH;

export function pathFocusIsActive(): boolean {
  return origin !== null || explicit !== null;
}

export function getPathFocusOrigin(): PathFocusOrigin | null {
  return origin;
}

export function subscribePathFocus(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit(): void {
  markPaperDirty();
  for (const listener of listeners) listener();
}

export function clearPathFocus(): void {
  if (!origin && !explicit) return;
  origin = null;
  explicit = null;
  emit();
}

export function setPathFocusOrigin(next: PathFocusOrigin | null): void {
  origin = next;
  explicit = null;
  emit();
}

/** Hero and tests: pin an explicit path. Not written to the scene. */
export function setPathFocusIds(ids: { shapes: Iterable<string>; connectors: Iterable<string> }): void {
  origin = null;
  explicit = {
    shapes: new Set(ids.shapes),
    connectors: new Set(ids.connectors),
  };
  emit();
}

function boundEdges(): Edge[] {
  const out: Edge[] = [];
  for (const connector of scene.connectors) {
    if (connector.fromId && connector.toId) {
      out.push({ from: connector.fromId, to: connector.toId, id: connector.id });
    }
  }
  return out;
}

function pushEdge(map: Map<string, Edge[]>, key: string, edge: Edge): void {
  const list = map.get(key);
  if (list) list.push(edge);
  else map.set(key, [edge]);
}

function walk(
  start: string,
  adj: Map<string, Edge[]>,
  toward: "to" | "from",
  shapes: Set<string>,
  connectors: Set<string>,
): void {
  const stack: { id: string; depth: number }[] = [{ id: start, depth: 0 }];
  const seen = new Set<string>([start]);
  shapes.add(start);
  while (stack.length) {
    const cur = stack.pop();
    if (!cur || cur.depth >= MAX_DEPTH) continue;
    for (const edge of adj.get(cur.id) ?? []) {
      const next = toward === "to" ? edge.to : edge.from;
      connectors.add(edge.id);
      if (seen.has(next)) continue;
      seen.add(next);
      shapes.add(next);
      stack.push({ id: next, depth: cur.depth + 1 });
    }
  }
}

export function computePathThrough(start: PathFocusOrigin): PathFocusSets {
  const edges = boundEdges();
  const fwd = new Map<string, Edge[]>();
  const back = new Map<string, Edge[]>();
  for (const edge of edges) {
    pushEdge(fwd, edge.from, edge);
    pushEdge(back, edge.to, edge);
  }

  const shapes = new Set<string>();
  const connectors = new Set<string>();

  if (start.kind === "connector") {
    const connector = scene.connectors.find((item) => item.id === start.id);
    if (!connector) return { shapes, connectors };
    connectors.add(connector.id);
    if (connector.fromId) shapes.add(connector.fromId);
    if (connector.toId) shapes.add(connector.toId);
    if (connector.toId) walk(connector.toId, fwd, "to", shapes, connectors);
    if (connector.fromId) walk(connector.fromId, back, "from", shapes, connectors);
    return { shapes, connectors };
  }

  shapes.add(start.id);
  const hasBound = edges.some((edge) => edge.from === start.id || edge.to === start.id);
  if (!hasBound) return { shapes, connectors };
  walk(start.id, fwd, "to", shapes, connectors);
  walk(start.id, back, "from", shapes, connectors);
  return { shapes, connectors };
}

export function computePathFocus(): PathFocusSets | null {
  if (explicit) return explicit;
  if (!origin) return null;
  if (origin.kind === "shape" && !scene.shapes.some((shape) => shape.id === origin?.id)) return null;
  if (origin.kind === "connector" && !scene.connectors.some((item) => item.id === origin?.id)) return null;
  return computePathThrough(origin);
}

export function withPathFocusDraw<T>(apply: boolean, fn: () => T): T {
  const prev = drawSets;
  drawSets = apply ? computePathFocus() : null;
  try {
    return fn();
  } finally {
    drawSets = prev;
  }
}

export function pathFocusMode(kind: "shape" | "connector" | "stroke", id: string): "full" | "on" | "off" {
  if (!drawSets) return "full";
  if (kind === "stroke") return "off";
  const on = kind === "shape" ? drawSets.shapes.has(id) : drawSets.connectors.has(id);
  return on ? "on" : "off";
}

export function connectorIsBound(connector: Connector): boolean {
  return Boolean(connector.fromId && connector.toId);
}

export function selectionCanFocusPath(): boolean {
  for (const id of scene.selectedIds) {
    const shape = scene.shapes.find((item) => item.id === id);
    if (shape) {
      if (scene.connectors.some((c) => c.fromId === id || c.toId === id)) return true;
      continue;
    }
    const connector = scene.connectors.find((item) => item.id === id);
    if (connector && connectorIsBound(connector)) return true;
  }
  return false;
}

export function focusPathFromSelection(): boolean {
  for (const id of scene.selectedIds) {
    const connector = scene.connectors.find((item) => item.id === id);
    if (connector && connectorIsBound(connector)) {
      setPathFocusOrigin({ kind: "connector", id });
      return true;
    }
    const shape = scene.shapes.find((item) => item.id === id);
    if (shape && scene.connectors.some((c) => c.fromId === id || c.toId === id)) {
      setPathFocusOrigin({ kind: "shape", id });
      return true;
    }
  }
  const id = scene.selectedIds[0];
  if (id && scene.shapes.some((shape) => shape.id === id)) {
    setPathFocusOrigin({ kind: "shape", id });
    return true;
  }
  return false;
}
