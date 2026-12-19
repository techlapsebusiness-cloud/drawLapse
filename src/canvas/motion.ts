import type { Edge, Item, Node } from "./scene";
import type { Pt } from "./route";

export const DRAW_MS = 420;
export const STAGGER_MS = 80;
export const STAGGER_CAP_MS = 600;
export const PULSE_HOP_MS = 280;
export const PULSE_PAUSE_MS = 140;
export const FLOW_DASH = 8;
export const FLOW_GAP = 6;
export const ARROW_LEN = 8;
export const ARROW_HALF = 3.2;
export const PATH_DIM = 0.25;
export const FLOW_UNDERLAY = 0.28;

export function easeOutCubic(t: number): number {
  const u = 1 - Math.min(1, Math.max(0, t));
  return 1 - u * u * u;
}

export function pathLength(points: readonly Pt[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return length;
}

/** Prefix of `points` whose arc length is `shown`. The last point is interpolated. */
export function sliceByLength(points: readonly Pt[], shown: number): Pt[] {
  if (points.length === 0) return [];
  const first = points[0]!;
  if (shown <= 0) return [{ x: first.x, y: first.y }];
  const out: Pt[] = [{ x: first.x, y: first.y }];
  let remain = shown;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (remain >= length) {
      out.push({ x: b.x, y: b.y });
      remain -= length;
      continue;
    }
    const t = length === 0 ? 0 : remain / length;
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    return out;
  }
  return out;
}

export function tangentAt(points: readonly Pt[]): Pt {
  for (let i = points.length - 1; i > 0; i--) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length > 1e-6) return { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
  }
  return { x: 1, y: 0 };
}

export function pointAlong(points: readonly Pt[], dist: number): { at: Pt; tangent: Pt } | null {
  if (points.length === 0) return null;
  const sliced = sliceByLength(points, Math.max(0, dist));
  const at = sliced[sliced.length - 1]!;
  return { at, tangent: tangentAt(sliced.length > 1 ? sliced : points) };
}

export function staggerDelay(index: number, count: number): number {
  if (count <= 1 || index <= 0) return 0;
  const step = Math.min(STAGGER_MS, STAGGER_CAP_MS / (count - 1));
  return index * step;
}

export function edgeSpeed(style: Edge["style"]): number {
  if (style === "async") return 22;
  if (style === "data") return 52;
  return 40;
}

/** Negative so dashes travel toward the head. `t` is ms. */
export function flowOffset(t: number, speed: number, dash = FLOW_DASH, gap = FLOW_GAP): number {
  const pattern = dash + gap;
  const period = (pattern / speed) * 1000;
  if (!(period > 0)) return 0;
  const wrapped = ((t % period) + period) % period;
  if (wrapped === 0) return 0;
  return -(wrapped / period) * pattern;
}

export type RevealPlan = {
  edges: ReadonlyMap<string, number>;
  duration: number;
};

function nodesOf(items: readonly Item[]): Node[] {
  return items.filter((item): item is Node => item.type === "node");
}

function edgesOf(items: readonly Item[]): Edge[] {
  return items.filter((item): item is Edge => item.type === "edge");
}

/**
 * Connector ids in flow order. Sources are nodes with no inbound edge.
 * A breadth-first walk emits each edge when its source is reached.
 * Cycle edges whose source is never reached follow, in creation order.
 */
export function buildRevealOrder(items: readonly Item[]): string[] {
  const nodes = nodesOf(items);
  const edges = edgesOf(items);
  const incoming = new Map<string, number>();
  const outgoing = new Map<string, Edge[]>();
  for (const node of nodes) {
    incoming.set(node.id, 0);
    outgoing.set(node.id, []);
  }
  for (const edge of edges) {
    if (!incoming.has(edge.from) || !incoming.has(edge.to)) continue;
    incoming.set(edge.to, (incoming.get(edge.to) ?? 0) + 1);
    outgoing.get(edge.from)!.push(edge);
  }
  const order: string[] = [];
  const seen = new Set<string>();
  const emitted = new Set<string>();
  const queue = nodes.filter((node) => (incoming.get(node.id) ?? 0) === 0).map((node) => node.id);
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const edge of outgoing.get(id) ?? []) {
      if (emitted.has(edge.id)) continue;
      emitted.add(edge.id);
      order.push(edge.id);
      if (!seen.has(edge.to)) queue.push(edge.to);
    }
  }
  for (const edge of edges) {
    if (!emitted.has(edge.id)) order.push(edge.id);
  }
  return order;
}

/** Connectors draw in graph order. Nodes stay put. Stagger is capped so a large diagram still lands quickly. */
export function revealPlan(items: readonly Item[]): RevealPlan {
  const order = buildRevealOrder(items);
  const edges = new Map<string, number>();
  let duration = 0;
  order.forEach((id, i) => {
    const start = staggerDelay(i, order.length);
    edges.set(id, start);
    duration = Math.max(duration, start + DRAW_MS);
  });
  return { edges, duration };
}

export function edgeProgress(plan: RevealPlan, id: string, t: number, reduced: boolean): number {
  const start = plan.edges.get(id);
  if (start === undefined) return 1;
  if (reduced) return t >= start ? 1 : 0;
  if (t <= start) return 0;
  return easeOutCubic((t - start) / DRAW_MS);
}

/** Directed shortest path of node ids, including both ends. Null when none exists. */
export function findPath(items: readonly Item[], fromId: string, toId: string): { nodes: string[]; edges: string[] } | null {
  if (fromId === toId) return { nodes: [fromId], edges: [] };
  const outgoing = new Map<string, Edge[]>();
  for (const edge of edgesOf(items)) {
    const list = outgoing.get(edge.from) ?? [];
    list.push(edge);
    outgoing.set(edge.from, list);
  }
  const prev = new Map<string, { node: string; edge: string }>();
  const queue = [fromId];
  const seen = new Set<string>([fromId]);
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const edge of outgoing.get(id) ?? []) {
      if (seen.has(edge.to)) continue;
      seen.add(edge.to);
      prev.set(edge.to, { node: id, edge: edge.id });
      if (edge.to === toId) {
        const nodes = [toId];
        const edges: string[] = [];
        let walk = toId;
        while (walk !== fromId) {
          const step = prev.get(walk);
          if (!step) return null;
          edges.push(step.edge);
          nodes.push(step.node);
          walk = step.node;
        }
        nodes.reverse();
        edges.reverse();
        return { nodes, edges };
      }
      queue.push(edge.to);
    }
  }
  return null;
}

export type PulseAt = { edgeId: string; dist: number; pause: boolean };

/** Pulse position along a path. `lengths` is the routed length of each edge, in order. */
export function pulseAlong(t: number, edgeIds: readonly string[], lengths: readonly number[]): PulseAt | null {
  if (edgeIds.length === 0) return null;
  const hop = PULSE_HOP_MS + PULSE_PAUSE_MS;
  const cycle = hop * edgeIds.length;
  const wrapped = ((t % cycle) + cycle) % cycle;
  const index = Math.min(edgeIds.length - 1, Math.floor(wrapped / hop));
  const local = wrapped - index * hop;
  const length = lengths[index] ?? 0;
  if (local >= PULSE_HOP_MS) return { edgeId: edgeIds[index]!, dist: length, pause: true };
  const u = easeOutCubic(local / PULSE_HOP_MS);
  return { edgeId: edgeIds[index]!, dist: length * u, pause: false };
}

export function replayDuration(items: readonly Item[]): number {
  return revealPlan(items).duration;
}
