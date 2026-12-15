export function distPointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - ax, py - ay);
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function rotationOf(item: { rotation?: number }): number {
  return item.rotation ?? 0;
}

export function rotatePoint(
  x: number,
  y: number,
  cx: number,
  cy: number,
  angle: number,
): { x: number; y: number } {
  if (angle === 0) return { x, y };
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = x - cx;
  const dy = y - cy;
  return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
}

export function snapAngle(angle: number, step = Math.PI / 12): number {
  return Math.round(angle / step) * step;
}

export function normalizeAngle(angle: number): number {
  const tau = Math.PI * 2;
  let a = angle % tau;
  if (a > Math.PI) a -= tau;
  if (a < -Math.PI) a += tau;
  return a;
}

/** Keep a running angle continuous across the ±π wrap of atan2. */
export function unwrapAngle(prev: number, next: number): number {
  return prev + normalizeAngle(next - prev);
}

export function polylineLength(
  points: readonly { x: number; y: number }[],
  close = false,
): number {
  if (points.length < 2) return 0;
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) continue;
    len += Math.hypot(b.x - a.x, b.y - a.y);
  }
  if (close) {
    const first = points[0];
    const last = points[points.length - 1];
    if (first && last) len += Math.hypot(last.x - first.x, last.y - first.y);
  }
  return len;
}

/** Ray-casting. Vertices on the boundary count as inside. */
export function pointInPolygon(
  px: number,
  py: number,
  poly: readonly { x: number; y: number }[],
): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (!a || !b) continue;
    const onEdge =
      Math.abs((b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x)) < 1e-8 &&
      px >= Math.min(a.x, b.x) - 1e-8 &&
      px <= Math.max(a.x, b.x) + 1e-8 &&
      py >= Math.min(a.y, b.y) - 1e-8 &&
      py <= Math.max(a.y, b.y) + 1e-8;
    if (onEdge) return true;
    const crosses = a.y > py !== b.y > py;
    if (!crosses) continue;
    const xAt = ((b.x - a.x) * (py - a.y)) / (b.y - a.y || 1e-12) + a.x;
    if (px < xAt) inside = !inside;
  }
  return inside;
}

function orient(
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number },
): number {
  const v = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  if (Math.abs(v) < 1e-9) return 0;
  return v > 0 ? 1 : -1;
}

function onSegment(
  a: { x: number; y: number },
  b: { x: number; y: number },
  p: { x: number; y: number },
): boolean {
  return (
    p.x >= Math.min(a.x, b.x) - 1e-9 &&
    p.x <= Math.max(a.x, b.x) + 1e-9 &&
    p.y >= Math.min(a.y, b.y) - 1e-9 &&
    p.y <= Math.max(a.y, b.y) + 1e-9
  );
}

export function segmentsIntersect(
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number },
  d: { x: number; y: number },
): boolean {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(a, b, c)) return true;
  if (o2 === 0 && onSegment(a, b, d)) return true;
  if (o3 === 0 && onSegment(c, d, a)) return true;
  if (o4 === 0 && onSegment(c, d, b)) return true;
  return false;
}

export function boxOverlapsPolygon(
  box: { x: number; y: number; w: number; h: number },
  poly: readonly { x: number; y: number }[],
): boolean {
  if (poly.length < 3 || box.w < 0 || box.h < 0) return false;
  const corners = [
    { x: box.x, y: box.y },
    { x: box.x + box.w, y: box.y },
    { x: box.x + box.w, y: box.y + box.h },
    { x: box.x, y: box.y + box.h },
  ];
  for (const corner of corners) {
    if (pointInPolygon(corner.x, corner.y, poly)) return true;
  }
  for (const p of poly) {
    if (p.x >= box.x && p.x <= box.x + box.w && p.y >= box.y && p.y <= box.y + box.h) return true;
  }
  const edges: [{ x: number; y: number }, { x: number; y: number }][] = [
    [corners[0], corners[1]],
    [corners[1], corners[2]],
    [corners[2], corners[3]],
    [corners[3], corners[0]],
  ];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (!a || !b) continue;
    for (const edge of edges) {
      const c = edge[0];
      const d = edge[1];
      if (c && d && segmentsIntersect(a, b, c, d)) return true;
    }
  }
  return false;
}
