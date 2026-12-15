import { distPointToSegment, normalizeAngle, rotatePoint, rotationOf } from "./geom";
import { shapeCenter } from "./shapes";
import type { Shape, Vec2 } from "./types";

export { shapeCenter } from "./shapes";

const ANCHOR_ANGLES = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i * Math.PI) / 4);

export type ContentBox = { x: number; y: number; w: number; h: number };

/** Painted bounds used for connector bind — not the selection / allocation box. */
export function contentBox(shape: Shape): ContentBox {
  if (shape.kind === "stamp" && shape.stampStyle === "arch") {
    return { x: shape.x, y: shape.y, w: shape.w, h: shape.h };
  }
  if (shape.kind === "circle") {
    return {
      x: shape.cx - shape.rx,
      y: shape.cy - shape.ry,
      w: Math.max(8, shape.rx * 2),
      h: Math.max(8, shape.ry * 2),
    };
  }
  if (shape.kind === "polygon") {
    const xs = shape.vertices.map((v) => v.x);
    const ys = shape.vertices.map((v) => v.y);
    const x0 = Math.min(...xs);
    const y0 = Math.min(...ys);
    const x1 = Math.max(...xs);
    const y1 = Math.max(...ys);
    return { x: x0, y: y0, w: Math.max(8, x1 - x0), h: Math.max(8, y1 - y0) };
  }
  if (shape.kind === "arrow") {
    return {
      x: Math.min(shape.x0, shape.x1),
      y: Math.min(shape.y0, shape.y1),
      w: Math.max(8, Math.abs(shape.x1 - shape.x0)),
      h: Math.max(8, Math.abs(shape.y1 - shape.y0)),
    };
  }
  return { x: shape.x, y: shape.y, w: shape.w, h: shape.h };
}

function localContentCenter(shape: Shape): Vec2 {
  if (shape.kind === "stamp" && shape.stampStyle === "arch") {
    return { x: shape.x + shape.w / 2, y: shape.y + shape.h / 2 };
  }
  const box = contentBox(shape);
  return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}

/** World-space center of the painted hull. */
export function contentCenter(shape: Shape): Vec2 {
  const local = localContentCenter(shape);
  const angle = rotationOf(shape);
  if (angle === 0) return local;
  const pivot = shapeCenter(shape);
  return rotatePoint(local.x, local.y, pivot.x, pivot.y, angle);
}

/** World AABB of the painted hull — Z-route obstacles, not selection. */
export function contentAabb(shape: Shape): ContentBox {
  const box = contentBox(shape);
  const angle = rotationOf(shape);
  if (angle === 0) return box;
  const pivot = shapeCenter(shape);
  const corners = [
    { x: box.x, y: box.y },
    { x: box.x + box.w, y: box.y },
    { x: box.x + box.w, y: box.y + box.h },
    { x: box.x, y: box.y + box.h },
  ];
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of corners) {
    const q = rotatePoint(p.x, p.y, pivot.x, pivot.y, angle);
    if (q.x < x0) x0 = q.x;
    if (q.y < y0) y0 = q.y;
    if (q.x > x1) x1 = q.x;
    if (q.y > y1) y1 = q.y;
  }
  return { x: x0, y: y0, w: Math.max(8, x1 - x0), h: Math.max(8, y1 - y0) };
}

/** N / NE / E / SE / S / SW / W / NW on the unrotated local box or ellipse. */
export function nodeAnchors(shape: Shape): Vec2[] {
  const pivot = shapeCenter(shape);
  const angle = rotationOf(shape);
  const local: Vec2[] = [];
  if (shape.kind === "arrow") {
    local.push({ x: shape.x0, y: shape.y0 }, { x: shape.x1, y: shape.y1 });
  } else if (shape.kind === "circle") {
    const rx = Math.max(1, shape.rx);
    const ry = Math.max(1, shape.ry);
    for (const a of ANCHOR_ANGLES) {
      local.push({ x: shape.cx + Math.cos(a) * rx, y: shape.cy + Math.sin(a) * ry });
    }
  } else if (shape.kind === "stamp" && shape.stampStyle === "arch") {
    local.push(...boxAnchors(shape.x, shape.y, shape.w, shape.h));
  } else {
    const box = contentBox(shape);
    local.push(...boxAnchors(box.x, box.y, box.w, box.h));
  }
  if (angle === 0) return local;
  return local.map((p) => rotatePoint(p.x, p.y, pivot.x, pivot.y, angle));
}

function boxAnchors(x: number, y: number, w: number, h: number): Vec2[] {
  const mx = x + w / 2;
  const my = y + h / 2;
  const x1 = x + w;
  const y1 = y + h;
  return [
    { x: mx, y },
    { x: x1, y },
    { x: x1, y: my },
    { x: x1, y: y1 },
    { x: mx, y: y1 },
    { x, y: y1 },
    { x, y: my },
    { x, y },
  ];
}

export function nearestAnchor(shape: Shape, towardX: number, towardY: number): Vec2 {
  const anchors = nodeAnchors(shape);
  let best = anchors[0] ?? contentCenter(shape);
  let bestD = Infinity;
  for (const p of anchors) {
    const d = Math.hypot(p.x - towardX, p.y - towardY);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function attachPoint(shape: Shape, towardX: number, towardY: number): Vec2 {
  if (shape.kind === "arrow") {
    return { x: shape.x1, y: shape.y1 };
  }
  return nearestAnchor(shape, towardX, towardY);
}

export function isBindableShape(shape: Shape): boolean {
  return shape.kind !== "arrow";
}

export function focusFromPoint(shape: Shape, point: Vec2): number {
  const pivot = shapeCenter(shape);
  const local = rotatePoint(point.x, point.y, pivot.x, pivot.y, -rotationOf(shape));
  const c = localContentCenter(shape);
  return Math.atan2(local.y - c.y, local.x - c.x);
}

export function anchorFromFocus(shape: Shape, focus: number): Vec2 {
  const pivot = shapeCenter(shape);
  const rot = rotationOf(shape);
  const c = localContentCenter(shape);
  const anchors = nodeAnchors(shape);
  let best = anchors[0] ?? contentCenter(shape);
  let bestDelta = Infinity;
  for (const p of anchors) {
    const local = rot === 0 ? p : rotatePoint(p.x, p.y, pivot.x, pivot.y, -rot);
    const angle = Math.atan2(local.y - c.y, local.x - c.x);
    const delta = Math.abs(normalizeAngle(angle - focus));
    if (delta < bestDelta) {
      bestDelta = delta;
      best = p;
    }
  }
  return best;
}

export function pointFromFocus(shape: Shape, focus: number): Vec2 {
  return anchorFromFocus(shape, focus);
}

function closestOnSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): Vec2 {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return { x: ax, y: ay };
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return { x: ax + t * dx, y: ay + t * dy };
}

function closestOnRect(px: number, py: number, x: number, y: number, w: number, h: number): Vec2 {
  const x0 = x;
  const y0 = y;
  const x1 = x + w;
  const y1 = y + h;
  if (px >= x0 && px <= x1 && py >= y0 && py <= y1) {
    const dL = px - x0;
    const dR = x1 - px;
    const dT = py - y0;
    const dB = y1 - py;
    const m = Math.min(dL, dR, dT, dB);
    if (m === dL) return { x: x0, y: py };
    if (m === dR) return { x: x1, y: py };
    if (m === dT) return { x: px, y: y0 };
    return { x: px, y: y1 };
  }
  return {
    x: Math.max(x0, Math.min(x1, px)),
    y: Math.max(y0, Math.min(y1, py)),
  };
}

function closestOnPolygon(px: number, py: number, verts: readonly Vec2[]): Vec2 {
  let best = verts[0] ?? { x: px, y: py };
  let bestD = Infinity;
  for (let i = 0; i < verts.length; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % verts.length];
    if (!a || !b) continue;
    const p = closestOnSegment(px, py, a.x, a.y, b.x, b.y);
    const d = Math.hypot(px - p.x, py - p.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** Closest outline point to the pointer — not the line-of-sight contact with the other end. */
export function closestOutlinePoint(shape: Shape, wx: number, wy: number): Vec2 {
  const c = shapeCenter(shape);
  const angle = rotationOf(shape);
  const local = rotatePoint(wx, wy, c.x, c.y, -angle);
  let p: Vec2;
  if (shape.kind === "circle") {
    const rx = Math.max(1, shape.rx);
    const ry = Math.max(1, shape.ry);
    const dx = local.x - shape.cx;
    const dy = local.y - shape.cy;
    if (Math.abs(rx - ry) < 1e-6) {
      const len = Math.hypot(dx, dy) || 1;
      p = { x: shape.cx + (dx / len) * rx, y: shape.cy + (dy / len) * ry };
    } else {
      const t = 1 / Math.sqrt((dx / rx) ** 2 + (dy / ry) ** 2 || 1e-8);
      p = { x: shape.cx + dx * t, y: shape.cy + dy * t };
    }
  } else if (shape.kind === "polygon") {
    p = closestOnPolygon(local.x, local.y, shape.vertices);
  } else if (shape.kind === "arrow") {
    p = closestOnSegment(local.x, local.y, shape.x0, shape.y0, shape.x1, shape.y1);
  } else {
    p = closestOnRect(local.x, local.y, shape.x, shape.y, shape.w, shape.h);
  }
  return rotatePoint(p.x, p.y, c.x, c.y, angle);
}

export function bindLanding(shape: Shape, towardX: number, towardY: number): Vec2 {
  return nearestAnchor(shape, towardX, towardY);
}

function outlineDistance(shape: Shape, x: number, y: number): number {
  const edge = attachPoint(shape, x, y);
  return Math.hypot(x - edge.x, y - edge.y);
}

export function bindCandidate(
  shapes: readonly Shape[],
  x: number,
  y: number,
  excludeId?: string,
): Shape | null {
  let best: Shape | null = null;
  let bestScore = Infinity;
  for (const shape of shapes) {
    if (!isBindableShape(shape)) continue;
    if (excludeId && shape.id === excludeId) continue;
    const pad = snapPad(shape);
    if (!pointHitsShape(shape, x, y, pad)) continue;
    const inside = pointHitsShape(shape, x, y, 0);
    const dist = outlineDistance(shape, x, y);
    const score = inside ? dist * 0.2 : dist;
    if (score < bestScore) {
      bestScore = score;
      best = shape;
    }
  }
  return best;
}

export function resolveBindEnd(
  shapes: readonly Shape[],
  x: number,
  y: number,
  excludeId?: string,
): { id: string; point: Vec2; focus: number } | null {
  const shape = bindCandidate(shapes, x, y, excludeId);
  if (!shape) return null;
  const point = nearestAnchor(shape, x, y);
  return { id: shape.id, point, focus: focusFromPoint(shape, point) };
}

function snapPad(shape: Shape): number {
  const [a, b, c, d] = shape.bbox;
  return Math.max(26, 0.3 * Math.max(c - a, d - b));
}

export function pointHitsShape(shape: Shape, x: number, y: number, extra: number): boolean {
  const c = shapeCenter(shape);
  const local = rotatePoint(x, y, c.x, c.y, -rotationOf(shape));
  x = local.x;
  y = local.y;
  if (shape.kind === "circle") {
    const nx = (x - shape.cx) / (shape.rx + extra);
    const ny = (y - shape.cy) / (shape.ry + extra);
    return nx * nx + ny * ny <= 1;
  }
  if (shape.kind === "arrow") {
    return distPointToSegment(x, y, shape.x0, shape.y0, shape.x1, shape.y1) <= extra + shape.size;
  }
  if (
    shape.kind === "rect" ||
    shape.kind === "cylinder" ||
    shape.kind === "text" ||
    shape.kind === "note" ||
    shape.kind === "frame" ||
    shape.kind === "stamp" ||
    shape.kind === "image"
  ) {
    return (
      x >= shape.x - extra &&
      x <= shape.x + shape.w + extra &&
      y >= shape.y - extra &&
      y <= shape.y + shape.h + extra
    );
  }
  if (shape.kind !== "polygon") return false;
  if (pointInPolygon(x, y, shape.vertices)) return true;
  for (let i = 0; i < shape.vertices.length; i++) {
    const a = shape.vertices[i];
    const b = shape.vertices[(i + 1) % shape.vertices.length];
    if (!a || !b) continue;
    if (distPointToSegment(x, y, a.x, a.y, b.x, b.y) <= extra) return true;
  }
  return false;
}

function pointInPolygon(x: number, y: number, verts: readonly Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
    const a = verts[i];
    const b = verts[j];
    if (!a || !b) continue;
    const hit =
      a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y + 1e-9) + a.x;
    if (hit) inside = !inside;
  }
  return inside;
}

export function nearestShape(
  shapes: readonly Shape[],
  x: number,
  y: number,
): Shape | null {
  let best: Shape | null = null;
  let bestD = Infinity;
  for (const shape of shapes) {
    const pad = snapPad(shape);
    if (!pointHitsShape(shape, x, y, pad)) continue;
    const c = shapeCenter(shape);
    const d = Math.hypot(x - c.x, y - c.y);
    if (d < bestD) {
      bestD = d;
      best = shape;
    }
  }
  return best;
}
