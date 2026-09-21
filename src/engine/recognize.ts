import { distPointToSegment, normalizeAngle, rotatePoint, rotationOf } from "./geom";
import { archContentBox, archIconCenter, archNodeAnchors } from "./archIcons";
import { newStrokeId } from "./scene";
import { shapeCenter } from "./shapes";
import type {
  CircleShape,
  Connector,
  CylinderShape,
  Point,
  PolygonShape,
  RectShape,
  SceneItem,
  Shape,
  Stroke,
  Vec2,
} from "./types";

function toVec(points: readonly Point[]): Vec2[] {
  return points.map((p) => ({ x: p.x, y: p.y }));
}

function hypot2(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function bounds(points: readonly Vec2[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  w: number;
  h: number;
  diag: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);
  return { minX, minY, maxX, maxY, w, h, diag: Math.hypot(w, h) };
}

function padBbox(
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  pad: number,
): [number, number, number, number] {
  return [minX - pad, minY - pad, maxX + pad, maxY + pad];
}

function centroid(points: readonly Vec2[]): Vec2 {
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
  }
  const n = Math.max(1, points.length);
  return { x: x / n, y: y / n };
}

function isClosed(points: readonly Vec2[], diag: number): boolean {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return false;
  return hypot2(first, last) <= Math.max(16, 0.28 * diag);
}

function rdp(points: readonly Vec2[], eps: number): Vec2[] {
  if (points.length < 3) return points.slice();
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return points.slice();
  let maxD = 0;
  let idx = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    if (!p) continue;
    const d = distPointToSegment(p.x, p.y, first.x, first.y, last.x, last.y);
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD > eps) {
    const left = rdp(points.slice(0, idx + 1), eps);
    const right = rdp(points.slice(idx), eps);
    return left.slice(0, -1).concat(right);
  }
  return [first, last];
}

function dropClose(points: Vec2[], minDist: number): Vec2[] {
  if (points.length === 0) return [];
  const out: Vec2[] = [];
  const first = points[0];
  if (!first) return [];
  out.push(first);
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    const prev = out[out.length - 1];
    if (!p || !prev) continue;
    if (hypot2(p, prev) >= minDist) out.push(p);
  }
  if (out.length >= 2) {
    const a = out[0];
    const b = out[out.length - 1];
    if (a && b && hypot2(a, b) < minDist) out.pop();
  }
  return out;
}

function meanAbs(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((s, v) => s + v, 0) / values.length;
}

function stdev(values: number[]): number {
  if (values.length === 0) return 0;
  const m = meanAbs(values);
  return Math.sqrt(meanAbs(values.map((v) => (v - m) ** 2)));
}

function distToRectEdge(
  px: number,
  py: number,
  x: number,
  y: number,
  w: number,
  h: number,
): number {
  const dl = Math.abs(px - x);
  const dr = Math.abs(px - (x + w));
  const dt = Math.abs(py - y);
  const db = Math.abs(py - (y + h));
  const inside = px >= x && px <= x + w && py >= y && py <= y + h;
  if (inside) return Math.min(dl, dr, dt, db);
  const cx = Math.min(Math.max(px, x), x + w);
  const cy = Math.min(Math.max(py, y), y + h);
  return Math.hypot(px - cx, py - cy);
}

function distToStadium(
  px: number,
  py: number,
  x: number,
  y: number,
  w: number,
  h: number,
): number {
  if (h >= w) {
    const r = w / 2;
    const cx = x + r;
    const top = y + r;
    const bot = y + h - r;
    if (py < top) return Math.abs(Math.hypot(px - cx, py - top) - r);
    if (py > bot) return Math.abs(Math.hypot(px - cx, py - bot) - r);
    return Math.abs(Math.abs(px - cx) - r);
  }
  const r = h / 2;
  const cy = y + r;
  const left = x + r;
  const right = x + w - r;
  if (px < left) return Math.abs(Math.hypot(px - left, py - cy) - r);
  if (px > right) return Math.abs(Math.hypot(px - right, py - cy) - r);
  return Math.abs(Math.abs(py - cy) - r);
}

function cornerClearance(
  points: readonly Vec2[],
  x: number,
  y: number,
  w: number,
  h: number,
): number {
  const corners = [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
  let min = Infinity;
  for (const c of corners) {
    let best = Infinity;
    for (const p of points) {
      const d = hypot2(c, p);
      if (d < best) best = d;
    }
    if (best < min) min = best;
  }
  return min;
}

function polygonArea(verts: readonly Vec2[]): number {
  let a = 0;
  for (let i = 0; i < verts.length; i++) {
    const p = verts[i];
    const q = verts[(i + 1) % verts.length];
    if (!p || !q) continue;
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

function regularize(verts: Vec2[]): Vec2[] {
  const c = centroid(verts);
  const rs = verts.map((v) => Math.hypot(v.x - c.x, v.y - c.y));
  const r = meanAbs(rs);
  if (r < 8 || stdev(rs) / r > 0.24) return verts;
  const first = verts[0];
  if (!first) return verts;
  const n = verts.length;
  const a0 = Math.atan2(first.y - c.y, first.x - c.x);
  const step = ((polygonArea(verts) >= 0 ? 1 : -1) * 2 * Math.PI) / n;
  return verts.map((_, i) => ({
    x: c.x + r * Math.cos(a0 + i * step),
    y: c.y + r * Math.sin(a0 + i * step),
  }));
}

function anglesAreSquare(verts: readonly Vec2[]): boolean {
  if (verts.length !== 4) return false;
  let ok = 0;
  for (let i = 0; i < 4; i++) {
    const a = verts[(i + 3) % 4];
    const b = verts[i];
    const c = verts[(i + 1) % 4];
    if (!a || !b || !c) continue;
    const abx = a.x - b.x;
    const aby = a.y - b.y;
    const cbx = c.x - b.x;
    const cby = c.y - b.y;
    const den = Math.hypot(abx, aby) * Math.hypot(cbx, cby);
    if (den < 1e-6) continue;
    const cos = (abx * cbx + aby * cby) / den;
    if (Math.abs(cos) < 0.35) ok += 1;
  }
  return ok >= 3;
}

export { shapeCenter } from "./shapes";

const ANCHOR_ANGLES = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i * Math.PI) / 4);

export type ContentBox = { x: number; y: number; w: number; h: number };

/** Painted bounds used for connector bind — not the selection / allocation box. */
export function contentBox(shape: Shape): ContentBox {
  if (shape.kind === "stamp" && shape.stampStyle === "arch") {
    return archContentBox(shape);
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
    return archIconCenter(shape);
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
    local.push(...archNodeAnchors(shape));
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

function radialAnisotropy(points: readonly Vec2[], c: Vec2): number {
  const axis: number[] = [];
  const diag: number[] = [];
  for (const p of points) {
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    const r = Math.hypot(dx, dy);
    if (r < 1) continue;
    const sector = ((Math.atan2(dy, dx) + Math.PI) * 8) / (2 * Math.PI);
    const bin = Math.round(sector) % 8;
    if (bin % 2 === 0) axis.push(r);
    else diag.push(r);
  }
  if (axis.length < 3 || diag.length < 3) return 1;
  return meanAbs(diag) / Math.max(1e-6, meanAbs(axis));
}

function cornerHits(
  points: readonly Vec2[],
  box: ReturnType<typeof bounds>,
  threshold: number,
): number {
  const corners = [
    { x: box.minX, y: box.minY },
    { x: box.maxX, y: box.minY },
    { x: box.maxX, y: box.maxY },
    { x: box.minX, y: box.maxY },
  ];
  let hits = 0;
  for (const corner of corners) {
    let best = Infinity;
    for (const p of points) {
      const d = hypot2(corner, p);
      if (d < best) best = d;
    }
    if (best <= threshold) hits += 1;
  }
  return hits;
}

function makeCircle(stroke: Stroke, cx: number, cy: number, r: number): CircleShape {
  return {
    id: newStrokeId(),
    kind: "circle",
    color: stroke.color,
    size: stroke.size,
    cx,
    cy,
    rx: r,
    ry: r,
    bbox: padBbox(cx - r, cy - r, cx + r, cy + r, stroke.size),
  };
}

function makeRect(
  stroke: Stroke,
  x: number,
  y: number,
  w: number,
  h: number,
): RectShape {
  if (Math.max(w, h) / Math.min(w, h) < 1.14) {
    const s = (w + h) / 2;
    x = x + w / 2 - s / 2;
    y = y + h / 2 - s / 2;
    w = s;
    h = s;
  }
  return {
    id: newStrokeId(),
    kind: "rect",
    color: stroke.color,
    size: stroke.size,
    x,
    y,
    w,
    h,
    bbox: padBbox(x, y, x + w, y + h, stroke.size),
  };
}

/** Score circle vs square together so a loop is not snapped to a box, and vice versa. */
function pickCircleOrRect(
  points: Vec2[],
  stroke: Stroke,
  box: ReturnType<typeof bounds>,
): CircleShape | RectShape | null {
  if (!isClosed(points, box.diag)) return null;

  const c = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
  const rInscribed = Math.min(box.w, box.h) / 2;
  if (rInscribed < 14) return null;

  const aniso = radialAnisotropy(points, c);
  const hits = cornerHits(points, box, 0.16 * Math.min(box.w, box.h));
  const circleErr =
    meanAbs(points.map((p) => Math.abs(Math.hypot(p.x - c.x, p.y - c.y) - rInscribed))) /
    rInscribed;
  const rectHug =
    meanAbs(points.map((p) => distToRectEdge(p.x, p.y, box.minX, box.minY, box.w, box.h))) /
    Math.min(box.w, box.h);
  const corners = dropClose(rdp(points, Math.max(4, 0.045 * box.diag)), 8);
  const squareish = anglesAreSquare(corners) && corners.length === 4;
  const elongated = Math.max(box.w, box.h) / Math.min(box.w, box.h) > 1.38;

  let circleScore = (1.38 - aniso) * (1.2 - circleErr) * (hits <= 1 ? 1.3 : hits === 2 ? 0.75 : 0.4);
  let rectScore =
    (aniso - 0.92) * (1.15 - rectHug) * (hits >= 3 ? 1.45 : hits === 2 ? 1.05 : 0.45);
  if (squareish) rectScore += 0.35;
  if (elongated) circleScore *= 0.35;

  if (circleScore < 0.18 && rectScore < 0.22) return null;

  if (aniso < 1.12 && hits <= 1 && circleErr < 0.18) {
    return makeCircle(stroke, c.x, c.y, rInscribed);
  }
  if ((hits >= 3 || squareish) && aniso > 1.16) {
    return makeRect(stroke, box.minX, box.minY, box.w, box.h);
  }
  if (circleScore > rectScore * 1.18) {
    return makeCircle(stroke, c.x, c.y, rInscribed);
  }
  if (rectScore > circleScore * 1.18) {
    return makeRect(stroke, box.minX, box.minY, box.w, box.h);
  }
  return null;
}

function tryCylinder(
  points: Vec2[],
  stroke: Stroke,
  box: ReturnType<typeof bounds>,
): CylinderShape | null {
  if (!isClosed(points, box.diag)) return null;
  if (Math.max(box.w, box.h) / Math.min(box.w, box.h) < 1.38) return null;
  const stadium = meanAbs(
    points.map((p) => distToStadium(p.x, p.y, box.minX, box.minY, box.w, box.h)),
  );
  const rect = meanAbs(
    points.map((p) => distToRectEdge(p.x, p.y, box.minX, box.minY, box.w, box.h)),
  );
  const corners = cornerClearance(points, box.minX, box.minY, box.w, box.h);
  if (stadium > 0.14 * Math.min(box.w, box.h)) return null;
  if (corners < 0.16 * Math.min(box.w, box.h) && rect <= stadium) return null;
  return {
    id: newStrokeId(),
    kind: "cylinder",
    color: stroke.color,
    size: stroke.size,
    x: box.minX,
    y: box.minY,
    w: box.w,
    h: box.h,
    bbox: padBbox(box.minX, box.minY, box.maxX, box.maxY, stroke.size),
  };
}

function tryPolygon(
  points: Vec2[],
  stroke: Stroke,
  box: ReturnType<typeof bounds>,
): PolygonShape | null {
  if (!isClosed(points, box.diag)) return null;
  const c = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
  if (radialAnisotropy(points, c) < 1.16) return null;
  if (cornerHits(points, box, 0.16 * Math.min(box.w, box.h)) <= 1) return null;
  let verts = dropClose(rdp(points, Math.max(5, 0.04 * box.diag)), Math.max(10, 0.08 * box.diag));
  if (verts.length < 3 || verts.length > 7 || verts.length === 4) return null;
  verts = regularize(verts);
  const xs = verts.map((v) => v.x);
  const ys = verts.map((v) => v.y);
  return {
    id: newStrokeId(),
    kind: "polygon",
    color: stroke.color,
    size: stroke.size,
    vertices: verts,
    bbox: padBbox(
      Math.min(...xs),
      Math.min(...ys),
      Math.max(...xs),
      Math.max(...ys),
      stroke.size,
    ),
  };
}

export function classifyStroke(stroke: Stroke, shapes: readonly Shape[]): SceneItem {
  const points = toVec(stroke.points);
  if (points.length < 6) return { bucket: "strokes", value: stroke };

  const first = points[0];
  const last = points[points.length - 1];
  if (first && last) {
    const from = bindCandidate(shapes, first.x, first.y);
    const to = bindCandidate(shapes, last.x, last.y, from?.id);
    if (from && to && from.id !== to.id) {
      const start = nearestAnchor(from, first.x, first.y);
      const end = nearestAnchor(to, last.x, last.y);
      const connector: Connector = {
        id: newStrokeId(),
        fromId: from.id,
        toId: to.id,
        fromFocus: focusFromPoint(from, start),
        toFocus: focusFromPoint(to, end),
        color: stroke.color,
        size: stroke.size,
      };
      return { bucket: "connectors", value: connector };
    }
  }

  const box = bounds(points);
  if (box.diag < 28) return { bucket: "strokes", value: stroke };

  const closedShape = pickCircleOrRect(points, stroke, box);
  if (closedShape) return { bucket: "shapes", value: closedShape };

  const cylinder = tryCylinder(points, stroke, box);
  if (cylinder) return { bucket: "shapes", value: cylinder };

  const polygon = tryPolygon(points, stroke, box);
  if (polygon) return { bucket: "shapes", value: polygon };

  return { bucket: "strokes", value: stroke };
}
