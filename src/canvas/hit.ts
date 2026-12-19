import { toWorld, type ScreenPt, type Viewport, type WorldPt } from "./coords";
import { strokeHit } from "./eraser";
import { ELBOW, routeNodes, type Pt } from "./route";
import { NODE_H, NODE_W, type Edge, type Item, type Node, type Stroke } from "./scene";

/** Screen px. The connector hit band stays this wide at every zoom. */
export const EDGE_HIT_PX = 12;

let hitCtx: CanvasRenderingContext2D | null | undefined;

function hitContext(): CanvasRenderingContext2D | null {
  if (hitCtx !== undefined) return hitCtx;
  if (typeof document === "undefined") {
    hitCtx = null;
    return null;
  }
  hitCtx = document.createElement("canvas").getContext("2d");
  return hitCtx;
}

/** Same orthogonal path the wire is drawn with, elbows included. */
function traceHit(ctx: CanvasRenderingContext2D, points: readonly Pt[]): void {
  const first = points[0];
  if (!first) return;
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  if (points.length === 2) {
    ctx.lineTo(points[1]!.x, points[1]!.y);
    return;
  }
  for (let i = 1; i < points.length - 1; i++) {
    const corner = points[i]!;
    const next = points[i + 1]!;
    ctx.arcTo(corner.x, corner.y, next.x, next.y, ELBOW);
  }
  const last = points[points.length - 1]!;
  ctx.lineTo(last.x, last.y);
}

function nodesById(items: readonly Item[]): Map<string, Node> {
  const nodes = new Map<string, Node>();
  for (const item of items) if (item.type === "node") nodes.set(item.id, item);
  return nodes;
}

/**
 * True when `p` falls inside a 12px stroke along the live route.
 * The stroke is the hit test. No point-to-segment distance is computed.
 */
export function edgeHit(edge: Edge, nodes: ReadonlyMap<string, Node>, p: WorldPt, zoom: number): boolean {
  const ctx = hitContext();
  const a = nodes.get(edge.from);
  const b = nodes.get(edge.to);
  if (!ctx || !a || !b) return false;
  const points = routeNodes(a, b, edge.fromSide, edge.toSide);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.lineWidth = EDGE_HIT_PX / zoom;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  traceHit(ctx, points);
  return ctx.isPointInStroke(p.x, p.y);
}

/** True when `p` lies inside the node's world rectangle, border included. */
export function nodeHit(node: Node, p: WorldPt): boolean {
  return p.x >= node.x && p.y >= node.y && p.x <= node.x + NODE_W && p.y <= node.y + NODE_H;
}

/** The topmost node under a world point. Screen points are converted before this is called. */
export function topmostNode(items: readonly Item[], p: WorldPt): Node | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i]!;
    if (item.type === "node" && nodeHit(item, p)) return item;
  }
  return null;
}

/**
 * Diagram hit testing at the input boundary. One `toWorld` conversion, then a world-space test.
 * The node's stored position is never rewritten for the current pan or zoom.
 */
export function nodeAt(items: readonly Item[], screen: ScreenPt, viewport: Viewport): Node | null {
  return topmostNode(items, toWorld(screen, viewport));
}

/** The topmost node or stroke under a world point. Edges are not selectable yet. */
export function pickSelectable(items: readonly Item[], p: WorldPt, strokeRadius: number): Node | Stroke | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i]!;
    if (item.type === "node" && nodeHit(item, p)) return item;
    if (item.type === "stroke" && strokeHit(item, p, strokeRadius)) return item;
  }
  return null;
}

/** The topmost node, connector, or stroke. A connector is hit by its 12px stroke. */
export function pickTarget(items: readonly Item[], p: WorldPt, strokeRadius: number, zoom: number): Node | Edge | Stroke | null {
  const nodes = nodesById(items);
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i]!;
    if (item.type === "node" && nodeHit(item, p)) return item;
    if (item.type === "edge" && edgeHit(item, nodes, p, zoom)) return item;
    if (item.type === "stroke" && strokeHit(item, p, strokeRadius)) return item;
  }
  return null;
}
