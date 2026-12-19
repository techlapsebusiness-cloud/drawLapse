import { NODE_H, NODE_W, type Item, type Node } from "./scene";

/** How far a wire leaves a side before it may turn, in world units. */
export const STUB = 14;
/** Corner radius of an orthogonal elbow, in world units. */
export const ELBOW = 2;

export type Pt = { x: number; y: number };
export type Side = "left" | "right" | "top" | "bottom";

const OUT: Record<Side, Pt> = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
};

/** The side of `node` that faces `toward`. Wide chips prefer a horizontal side. */
export function facingSide(node: Node, toward: Pt): Side {
  const dx = toward.x - (node.x + NODE_W / 2);
  const dy = toward.y - (node.y + NODE_H / 2);
  if (Math.abs(dx) * NODE_H >= Math.abs(dy) * NODE_W) return dx >= 0 ? "right" : "left";
  return dy >= 0 ? "bottom" : "top";
}

/** Centre of one side, in world space. */
export function portPoint(node: Node, side: Side): Pt {
  const cx = node.x + NODE_W / 2;
  const cy = node.y + NODE_H / 2;
  if (side === "left") return { x: node.x, y: cy };
  if (side === "right") return { x: node.x + NODE_W, y: cy };
  if (side === "top") return { x: cx, y: node.y };
  return { x: cx, y: node.y + NODE_H };
}

function dedupe(points: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const point of points) {
    const last = out[out.length - 1];
    if (last && Math.abs(point.x - last.x) < 1e-6 && Math.abs(point.y - last.y) < 1e-6) continue;
    out.push(point);
  }
  return out;
}

/**
 * Leave `start` along `startDir`, arrive at `end` against `endDir`, and join the stubs
 * with an orthogonal Z or L. The points are corners; the 2px elbow is applied when drawing.
 */
export function orthogonalRoute(start: Pt, startDir: Pt, end: Pt, endDir: Pt): Pt[] {
  const s = { x: start.x + startDir.x * STUB, y: start.y + startDir.y * STUB };
  const e = { x: end.x + endDir.x * STUB, y: end.y + endDir.y * STUB };
  const startHoriz = Math.abs(startDir.x) >= Math.abs(startDir.y);
  const endHoriz = Math.abs(endDir.x) >= Math.abs(endDir.y);
  const pts: Pt[] = [start, s];
  if (startHoriz === endHoriz) {
    if (startHoriz) {
      const midY = (s.y + e.y) / 2;
      if (Math.abs(s.y - e.y) > 0.5) pts.push({ x: s.x, y: midY }, { x: e.x, y: midY });
    } else {
      const midX = (s.x + e.x) / 2;
      if (Math.abs(s.x - e.x) > 0.5) pts.push({ x: midX, y: s.y }, { x: midX, y: e.y });
    }
  } else if (startHoriz) {
    pts.push({ x: e.x, y: s.y });
  } else {
    pts.push({ x: s.x, y: e.y });
  }
  pts.push(e, end);
  return dedupe(pts);
}

export const SIDES: readonly Side[] = ["top", "right", "bottom", "left"];
/** Visible port diameter, in screen px. The hit target is larger and separate. */
export const PORT_DOT = { fine: 4, coarse: 5 } as const;
/** Port hit radius, in screen px. Divide by zoom before comparing with world points. */
export const PORT_HIT = { fine: 15, coarse: 20 } as const;

function interior(node: Node, p: Pt): boolean {
  return p.x > node.x && p.x < node.x + NODE_W && p.y > node.y && p.y < node.y + NODE_H;
}

/**
 * The port under `p`, or null when `p` is inside the chip. The body owns its interior
 * so a click still selects; the radius applies on and outside the border.
 */
export function portOnNode(node: Node, p: Pt, radius: number): Side | null {
  if (interior(node, p)) return null;
  let best: Side | null = null;
  let bestD = radius;
  for (const side of SIDES) {
    const at = portPoint(node, side);
    const d = Math.hypot(p.x - at.x, p.y - at.y);
    if (d <= bestD) {
      best = side;
      bestD = d;
    }
  }
  return best;
}

/** Topmost node whose port, not its interior, is within `radius` of `p`. */
export function topmostPort(items: readonly Item[], p: Pt, radius: number): { id: string; side: Side } | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (item?.type !== "node") continue;
    const side = portOnNode(item, p, radius);
    if (side) return { id: item.id, side };
  }
  return null;
}

/** Orthogonal path between two nodes. A null side re-picks; a set side stays pinned. */
export function routeNodes(a: Node, b: Node, fromSide: Side | null = null, toSide: Side | null = null): Pt[] {
  const ac = { x: a.x + NODE_W / 2, y: a.y + NODE_H / 2 };
  const bc = { x: b.x + NODE_W / 2, y: b.y + NODE_H / 2 };
  const aSide = fromSide ?? facingSide(a, bc);
  const bSide = toSide ?? facingSide(b, ac);
  return orthogonalRoute(portPoint(a, aSide), OUT[aSide], portPoint(b, bSide), OUT[bSide]);
}

/** Halfway along the polyline, which is where a label sits. */
export function pathMidpoint(points: readonly Pt[]): Pt | null {
  if (points.length === 0) return null;
  if (points.length === 1) return points[0] ?? null;
  let total = 0;
  const lengths: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]!;
    const next = points[i]!;
    const length = Math.hypot(next.x - prev.x, next.y - prev.y);
    lengths.push(length);
    total += length;
  }
  let remain = total / 2;
  for (let i = 1; i < points.length; i++) {
    const length = lengths[i - 1] ?? 0;
    const prev = points[i - 1]!;
    const next = points[i]!;
    if (remain <= length || i === points.length - 1) {
      const t = length === 0 ? 0 : remain / length;
      return { x: prev.x + (next.x - prev.x) * t, y: prev.y + (next.y - prev.y) * t };
    }
    remain -= length;
  }
  return points[points.length - 1] ?? null;
}
