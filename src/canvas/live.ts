import { chipPalette, type ChipPalette } from "./chip";
import {
  FLOW_DASH,
  FLOW_GAP,
  edgeProgress,
  edgeSpeed,
  findPath,
  flowOffset,
  pathLength,
  pointAlong,
  pulseAlong,
  replayDuration,
  revealPlan,
  sliceByLength,
} from "./motion";
import {
  applyView,
  clearCanvas,
  drawArrowhead,
  edgeColor,
  edgeWidth,
  nodesById,
  traceRoute,
} from "./render";
import { routeNodes } from "./route";
import type { Edge, Item, Node, Scene } from "./scene";

export type LiveSession =
  | { kind: "off" }
  | { kind: "replay"; t0: number }
  | { kind: "path"; from: string; to: string; t0: number };

export type LiveView = {
  session: LiveSession;
  selectedEdge: string | null;
  reduced: boolean;
  now: number;
};

const listeners = new Set<() => void>();
let session: LiveSession = { kind: "off" };

function emit(): void {
  for (const listener of listeners) listener();
}

export function liveSession(): LiveSession {
  return session;
}

export function subscribeLive(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function stopLive(): void {
  if (session.kind === "off") return;
  session = { kind: "off" };
  emit();
}

export function startReplay(now = performance.now()): void {
  session = { kind: "replay", t0: now };
  emit();
}

export function startPath(from: string, to: string, now = performance.now()): void {
  session = { kind: "path", from, to, t0: now };
  emit();
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function liveTime(view: LiveView): number {
  if (view.session.kind === "off") return view.now;
  return Math.max(0, view.now - view.session.t0);
}

export function liveHasWork(view: LiveView, items: readonly Item[]): boolean {
  if (view.session.kind === "replay") return liveTime(view) < replayDuration(items) + 80;
  if (view.session.kind === "path") return !view.reduced;
  if (view.selectedEdge && !view.reduced) return items.some((item) => item.id === view.selectedEdge && item.type === "edge");
  return false;
}

export type PaperMotion = {
  hide: ReadonlySet<string>;
  keep: ReadonlySet<string> | null;
  underlay: ReadonlySet<string>;
};

export function paperMotion(items: readonly Item[], view: LiveView): PaperMotion {
  const hide = new Set<string>();
  const underlay = new Set<string>();
  let keep: Set<string> | null = null;
  const t = liveTime(view);
  if (view.session.kind === "replay") {
    const plan = revealPlan(items);
    for (const item of items) {
      if (item.type !== "edge") continue;
      if (edgeProgress(plan, item.id, t, view.reduced) < 1) hide.add(item.id);
      else if (!view.reduced) underlay.add(item.id);
    }
  } else if (view.session.kind === "path") {
    const path = findPath(items, view.session.from, view.session.to);
    keep = new Set(path ? [...path.nodes, ...path.edges] : []);
    if (!view.reduced && path) for (const id of path.edges) underlay.add(id);
  } else if (view.selectedEdge && !view.reduced) {
    underlay.add(view.selectedEdge);
  }
  return { hide, keep, underlay };
}

function flowingIds(items: readonly Item[], view: LiveView): Set<string> {
  const ids = new Set<string>();
  if (view.reduced) return ids;
  const t = liveTime(view);
  if (view.session.kind === "replay") {
    const plan = revealPlan(items);
    for (const item of items) {
      if (item.type === "edge" && edgeProgress(plan, item.id, t, false) >= 1) ids.add(item.id);
    }
    return ids;
  }
  if (view.session.kind === "path") {
    const path = findPath(items, view.session.from, view.session.to);
    if (path) for (const id of path.edges) ids.add(id);
    return ids;
  }
  if (view.selectedEdge) ids.add(view.selectedEdge);
  return ids;
}

function drawFlow(ctx: CanvasRenderingContext2D, edge: Edge, nodes: ReadonlyMap<string, Node>, palette: ChipPalette, t: number): void {
  const a = nodes.get(edge.from);
  const b = nodes.get(edge.to);
  if (!a || !b) return;
  const points = routeNodes(a, b, edge.fromSide, edge.toSide);
  const speed = edgeSpeed(edge.style);
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "butt";
  ctx.lineWidth = edgeWidth(edge.style);
  ctx.strokeStyle = edgeColor(edge, palette);
  ctx.globalAlpha = edge.style === "async" ? 0.7 : 1;
  ctx.setLineDash([FLOW_DASH, FLOW_GAP]);
  ctx.lineDashOffset = flowOffset(t, speed);
  traceRoute(ctx, points);
  ctx.stroke();
  ctx.setLineDash([]);
  drawArrowhead(ctx, points, edgeColor(edge, palette));
  ctx.restore();
}

function drawGrowing(ctx: CanvasRenderingContext2D, edge: Edge, nodes: ReadonlyMap<string, Node>, palette: ChipPalette, progress: number): void {
  const a = nodes.get(edge.from);
  const b = nodes.get(edge.to);
  if (!a || !b || progress <= 0) return;
  const points = routeNodes(a, b, edge.fromSide, edge.toSide);
  const shown = sliceByLength(points, pathLength(points) * progress);
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "butt";
  ctx.setLineDash([]);
  ctx.lineWidth = edgeWidth(edge.style);
  ctx.strokeStyle = edgeColor(edge, palette);
  traceRoute(ctx, shown);
  ctx.stroke();
  drawArrowhead(ctx, shown, edgeColor(edge, palette));
  ctx.restore();
}

/**
 * Animated items only. `t` is milliseconds since this animation's origin.
 * Static connectors stay on paper; this layer redraws the ones that move.
 */
export function drawLive(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  t: number,
  view: Omit<LiveView, "now">,
  palette: ChipPalette = chipPalette(),
): void {
  const items = scene.items;
  const nodes = nodesById(items);
  const live: LiveView = { ...view, now: view.session.kind === "off" ? 0 : view.session.t0 + t };
  if (view.session.kind === "replay") {
    const plan = revealPlan(items);
    for (const item of items) {
      if (item.type !== "edge") continue;
      const progress = edgeProgress(plan, item.id, t, view.reduced);
      if (progress > 0 && progress < 1) drawGrowing(ctx, item, nodes, palette, progress);
    }
  }
  const flow = flowingIds(items, live);
  for (const item of items) {
    if (item.type === "edge" && flow.has(item.id)) drawFlow(ctx, item, nodes, palette, t);
  }
  if (view.session.kind === "path" && !view.reduced) {
    const path = findPath(items, view.session.from, view.session.to);
    if (path && path.edges.length > 0) {
      const lengths = path.edges.map((id) => {
        const edge = items.find((item) => item.id === id);
        if (edge?.type !== "edge") return 0;
        const a = nodes.get(edge.from);
        const b = nodes.get(edge.to);
        if (!a || !b) return 0;
        return pathLength(routeNodes(a, b, edge.fromSide, edge.toSide));
      });
      const pulse = pulseAlong(t, path.edges, lengths);
      if (pulse) {
        const edge = items.find((item) => item.id === pulse.edgeId);
        if (edge?.type === "edge") {
          const a = nodes.get(edge.from);
          const b = nodes.get(edge.to);
          if (a && b) {
            const at = pointAlong(routeNodes(a, b, edge.fromSide, edge.toSide), pulse.dist);
            if (at) {
              ctx.save();
              ctx.fillStyle = palette.ink;
              ctx.beginPath();
              ctx.arc(at.at.x, at.at.y, 4.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }
        }
      }
    }
  }
}

export function paintLive(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  dpr: number,
  view: LiveView,
  palette?: ChipPalette,
): void {
  clearCanvas(ctx);
  if (view.session.kind === "off" && !liveHasWork(view, scene.items)) return;
  applyView(ctx, scene.viewport, dpr);
  drawLive(ctx, scene, liveTime(view), view, palette);
}
