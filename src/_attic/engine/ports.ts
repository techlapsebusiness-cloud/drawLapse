import { rotatePoint, rotationOf } from "./geom";
import { contentBox, pointHitsShape, type ContentBox } from "./recognize";
import { shapeCenter } from "./shapes";
import type { PortSide, Shape, Vec2 } from "./types";

export type { PortSide };

export const PORT_SIDES: readonly PortSide[] = ["n", "e", "s", "w"];
export const PORT_STUB = 22;
export const PORT_CORNER = 9;
/** Below this zoom the four hit targets overlap the shape, so ports are hidden. */
export const PORT_ZOOM_MIN = 0.6;

const OUT: Record<PortSide, Vec2> = {
  n: { x: 0, y: -1 },
  e: { x: 1, y: 0 },
  s: { x: 0, y: 1 },
  w: { x: -1, y: 0 },
};

export function portVisualPx(coarse: boolean): number {
  return coarse ? 11 : 9;
}

export function portHitPx(coarse: boolean): number {
  return coarse ? 44 : 34;
}

export function portsSuppressed(scale: number): boolean {
  return scale < PORT_ZOOM_MIN;
}

export function edgePoint(box: ContentBox, side: PortSide): Vec2 {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  if (side === "n") return { x: cx, y: box.y };
  if (side === "s") return { x: cx, y: box.y + box.h };
  if (side === "e") return { x: box.x + box.w, y: cy };
  return { x: box.x, y: cy };
}

/** Which edge of `box` faces `toward`. The box is in the same space as the point. */
export function facingSide(box: ContentBox, toward: Vec2): PortSide {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const dx = toward.x - cx;
  const dy = toward.y - cy;
  if (Math.abs(dx) * box.h >= Math.abs(dy) * box.w) return dx >= 0 ? "e" : "w";
  return dy >= 0 ? "s" : "n";
}

export function worldOutward(shape: Shape, side: PortSide): Vec2 {
  const local = OUT[side];
  const angle = rotationOf(shape);
  if (!angle) return local;
  return rotatePoint(local.x, local.y, 0, 0, angle);
}

/** `side === null` re-picks the edge that faces `toward`. A set side stays pinned. */
export function resolvePort(shape: Shape, side: PortSide | null, toward: Vec2): { point: Vec2; side: PortSide } {
  const pivot = shapeCenter(shape);
  const angle = rotationOf(shape);
  const localToward = angle ? rotatePoint(toward.x, toward.y, pivot.x, pivot.y, -angle) : toward;
  const box = contentBox(shape);
  const chosen = side ?? facingSide(box, localToward);
  const local = edgePoint(box, chosen);
  const point = angle ? rotatePoint(local.x, local.y, pivot.x, pivot.y, angle) : local;
  return { point, side: chosen };
}

function quad(a: Vec2, c: Vec2, b: Vec2, t: number): Vec2 {
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    y: u * u * a.y + 2 * u * t * c.y + t * t * b.y,
  };
}

function fillet(points: Vec2[], radius: number): Vec2[] {
  if (points.length < 3) return points;
  const out: Vec2[] = [points[0]!];
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1]!;
    const cur = points[i]!;
    const next = points[i + 1]!;
    const d1 = Math.hypot(cur.x - prev.x, cur.y - prev.y);
    const d2 = Math.hypot(next.x - cur.x, next.y - cur.y);
    const cut = Math.min(radius, d1 / 2, d2 / 2);
    if (cut < 0.5 || d1 < 0.5 || d2 < 0.5) {
      out.push(cur);
      continue;
    }
    const ux = (cur.x - prev.x) / d1;
    const uy = (cur.y - prev.y) / d1;
    const vx = (next.x - cur.x) / d2;
    const vy = (next.y - cur.y) / d2;
    const a = { x: cur.x - ux * cut, y: cur.y - uy * cut };
    const b = { x: cur.x + vx * cut, y: cur.y + vy * cut };
    out.push(a);
    for (let step = 1; step <= 4; step++) out.push(quad(a, cur, b, step / 4));
  }
  out.push(points[points.length - 1]!);
  return out;
}

function dedupe(points: Vec2[]): Vec2[] {
  const out: Vec2[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (last && Math.hypot(p.x - last.x, p.y - last.y) < 0.4) continue;
    out.push(p);
  }
  return out;
}

/**
 * Leave `start` along `startDir`, arrive at `end` against `endDir`, then join the stubs.
 * Parallel exits use a Z. Perpendicular exits use an L.
 */
export function orthogonalRoute(start: Vec2, startDir: Vec2, end: Vec2, endDir: Vec2): Vec2[] {
  const s = { x: start.x + startDir.x * PORT_STUB, y: start.y + startDir.y * PORT_STUB };
  const e = { x: end.x + endDir.x * PORT_STUB, y: end.y + endDir.y * PORT_STUB };
  const startHoriz = Math.abs(startDir.x) >= Math.abs(startDir.y);
  const endHoriz = Math.abs(endDir.x) >= Math.abs(endDir.y);
  const pts: Vec2[] = [start, s];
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
  return fillet(dedupe(pts), PORT_CORNER);
}

export function pointInBox(p: Vec2, box: ContentBox): boolean {
  return p.x >= box.x && p.x <= box.x + box.w && p.y >= box.y && p.y <= box.y + box.h;
}

/**
 * A stroke becomes a connector only when it starts inside one shape, ends inside another,
 * and leaves the source bounds in between. Either end on empty canvas stays ink.
 */
export function strokeBridge(
  points: readonly Vec2[],
  shapes: readonly Shape[],
): { from: Shape; to: Shape } | null {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last || points.length < 2) return null;
  const inside = (p: Vec2): Shape | undefined => {
    for (let i = shapes.length - 1; i >= 0; i--) {
      const shape = shapes[i];
      if (!shape || shape.kind === "arrow") continue;
      if (pointHitsShape(shape, p.x, p.y, 0)) return shape;
    }
    return undefined;
  };
  const from = inside(first);
  const to = inside(last);
  if (!from || !to || from.id === to.id) return null;
  const left = points.some((p) => !pointHitsShape(from, p.x, p.y, 0));
  if (!left) return null;
  return { from, to };
}

export function portScreenDistance(a: Vec2, b: Vec2, scale: number): number {
  return Math.hypot(a.x - b.x, a.y - b.y) * scale;
}

export function portUnderPoint(
  shapes: readonly Shape[],
  wx: number,
  wy: number,
  scale: number,
  coarse: boolean,
  excludeId?: string,
): { id: string; side: PortSide } | null {
  if (portsSuppressed(scale)) return null;
  const limit = portHitPx(coarse);
  let best: { id: string; side: PortSide; d: number } | null = null;
  for (const shape of shapes) {
    if (shape.kind === "arrow" || shape.id === excludeId) continue;
    const toward = { x: wx, y: wy };
    for (const side of PORT_SIDES) {
      const point = resolvePort(shape, side, toward).point;
      const d = portScreenDistance(point, toward, scale);
      if (d <= limit && (!best || d < best.d)) best = { id: shape.id, side, d };
    }
  }
  return best ? { id: best.id, side: best.side } : null;
}
