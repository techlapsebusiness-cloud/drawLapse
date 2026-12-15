import { orthogonalRoute, resolvePort, worldOutward } from "./ports";
import { attachPoint, contentAabb, contentCenter, pointFromFocus } from "./recognize";
import { getShapeById, scene } from "./scene";
import { snapScalar } from "./snap";
import { GRID_SPACING, type ArrowShape, type Connector, type ConnectorRoute, type Shape, type Vec2 } from "./types";

const CURVE_STEPS = 22;

function channelHits(x: number, y0: number, y1: number, exclude: Set<string>): boolean {
  const pad = 10;
  const top = Math.min(y0, y1);
  const bot = Math.max(y0, y1);
  const left = x - pad;
  const right = x + pad;
  for (const shape of scene.shapes) {
    if (exclude.has(shape.id)) continue;
    if (shape.kind === "arrow") continue;
    const box = contentAabb(shape);
    const a = box.x;
    const b = box.y;
    const c = box.x + box.w;
    const d = box.y + box.h;
    if (left < c && right > a && top < d && bot > b) return true;
  }
  return false;
}

function clearZSpine(preferred: number, y0: number, y1: number, exclude: Set<string>): number {
  if (!channelHits(preferred, y0, y1, exclude)) return preferred;
  for (let i = 1; i <= 8; i++) {
    const step = i * GRID_SPACING;
    const right = preferred + step;
    if (!channelHits(right, y0, y1, exclude)) return right;
    const left = preferred - step;
    if (!channelHits(left, y0, y1, exclude)) return left;
  }
  return preferred;
}

function quadPoint(a: Vec2, c: Vec2, b: Vec2, t: number): Vec2 {
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    y: u * u * a.y + 2 * u * t * c.y + t * t * b.y,
  };
}

function sampleCurve(start: Vec2, control: Vec2, end: Vec2): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i <= CURVE_STEPS; i++) {
    pts.push(quadPoint(start, control, end, i / CURVE_STEPS));
  }
  return pts;
}

export function migrateRoute(route: string | undefined): ConnectorRoute {
  if (route === "orthogonal" || route === "z") return "z";
  if (route === "curve") return "curve";
  return "straight";
}

export function routedArrowPath(
  start: Vec2,
  end: Vec2,
  route: ConnectorRoute | undefined,
  bend?: Vec2,
  opts?: { fromId?: string; toId?: string },
): Vec2[] {
  const kind = migrateRoute(route);
  if (kind === "curve") {
    const control = bend ?? { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
    return sampleCurve(start, control, end);
  }
  if (kind === "z") {
    const dx = end.x - start.x;
    const gap = Math.max(GRID_SPACING, Math.abs(dx) * 0.12);
    const raw = bend?.x ?? (Math.abs(dx) < 16 ? start.x + (dx >= 0 ? gap : -gap) : (start.x + end.x) / 2);
    const scale = scene.camera.scale;
    const exclude = new Set<string>();
    if (opts?.fromId) exclude.add(opts.fromId);
    if (opts?.toId) exclude.add(opts.toId);
    const spine = clearZSpine(snapScalar(raw, scale, false), start.y, end.y, exclude);
    return [start, { x: spine, y: start.y }, { x: spine, y: end.y }, end];
  }
  return [start, end];
}

function boundEnd(
  shape: Shape | undefined,
  focus: number | undefined,
  toward: Vec2 | undefined,
  fallback: Vec2 | undefined,
): Vec2 | null {
  if (shape) {
    if (focus !== undefined) return pointFromFocus(shape, focus);
    if (toward) return attachPoint(shape, toward.x, toward.y);
    return attachPoint(shape, contentCenter(shape).x + 1, contentCenter(shape).y);
  }
  return fallback ?? null;
}

export function usesPortSides(connector: Connector): boolean {
  return connector.fromSide !== undefined || connector.toSide !== undefined;
}

export function portConnectorGeometry(
  connector: Connector,
): { start: Vec2; end: Vec2; startDir: Vec2; endDir: Vec2 } | null {
  const from = connector.fromId ? getShapeById(connector.fromId) : undefined;
  const to = connector.toId ? getShapeById(connector.toId) : undefined;
  if (!from || !to) return null;
  const fromCenter = contentCenter(from);
  const toCenter = contentCenter(to);
  const start = resolvePort(from, connector.fromSide ?? null, toCenter);
  const end = resolvePort(to, connector.toSide ?? null, fromCenter);
  return {
    start: start.point,
    end: end.point,
    startDir: worldOutward(from, start.side),
    endDir: worldOutward(to, end.side),
  };
}

export function connectorEnds(connector: Connector): { start: Vec2; end: Vec2 } | null {
  if (usesPortSides(connector)) {
    const geom = portConnectorGeometry(connector);
    return geom ? { start: geom.start, end: geom.end } : null;
  }
  const from = connector.fromId ? getShapeById(connector.fromId) : undefined;
  const to = connector.toId ? getShapeById(connector.toId) : undefined;
  if (connector.fromId && !from) return null;
  if (connector.toId && !to) return null;
  const towardStart = to ? contentCenter(to) : connector.end;
  const towardEnd = from ? contentCenter(from) : connector.start;
  const start = boundEnd(from, connector.fromFocus, towardStart, connector.start);
  const end = boundEnd(to, connector.toFocus, towardEnd, connector.end);
  if (!start || !end) return null;
  return { start, end };
}

const pathCache = new Map<string, { sig: string; pts: Vec2[] }>();

function connectorSig(connector: Connector, start: Vec2, end: Vec2): string {
  const bend = connector.bend;
  return `${start.x.toFixed(2)},${start.y.toFixed(2)},${end.x.toFixed(2)},${end.y.toFixed(2)},${migrateRoute(connector.route)},${bend?.x ?? ""},${bend?.y ?? ""},${connector.fromId ?? ""},${connector.toId ?? ""},${connector.fromSide ?? ""},${connector.toSide ?? ""}`;
}

export function connectorPath(connector: Connector): Vec2[] | null {
  const geom = usesPortSides(connector) ? portConnectorGeometry(connector) : null;
  const ends = geom ?? connectorEnds(connector);
  if (!ends) {
    pathCache.delete(connector.id);
    return null;
  }
  const sig = connectorSig(connector, ends.start, ends.end);
  const hit = pathCache.get(connector.id);
  if (hit && hit.sig === sig) return hit.pts;
  const pts = geom
    ? orthogonalRoute(geom.start, geom.startDir, geom.end, geom.endDir)
    : routedArrowPath(ends.start, ends.end, connector.route, connector.bend, {
        fromId: connector.fromId,
        toId: connector.toId,
      });
  pathCache.set(connector.id, { sig, pts });
  return pts;
}

export function pruneConnectorCache(): void {
  if (pathCache.size <= scene.connectors.length + 4) return;
  const keep = new Set(scene.connectors.map((c) => c.id));
  for (const id of pathCache.keys()) {
    if (!keep.has(id)) pathCache.delete(id);
  }
}

export function arrowShapePath(shape: ArrowShape): Vec2[] {
  return routedArrowPath(
    { x: shape.x0, y: shape.y0 },
    { x: shape.x1, y: shape.y1 },
    shape.route,
    shape.bend,
  );
}

export function connectorBbox(connector: Connector): [number, number, number, number] | null {
  const pts = connectorPath(connector);
  if (!pts || pts.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const pad = connector.size + 8;
  const grow = (p: Vec2): void => {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  };
  for (const p of pts) grow(p);
  if (connector.bend) grow(connector.bend);
  return [minX - pad, minY - pad, maxX + pad, maxY + pad];
}

export function connectorMid(pts: readonly Vec2[]): Vec2 {
  if (pts.length === 0) return { x: 0, y: 0 };
  if (pts.length === 2) {
    const a = pts[0]!;
    const b = pts[1]!;
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }
  const i = Math.floor(pts.length / 2);
  return pts[i] ?? pts[0]!;
}

export function bendHandlePos(start: Vec2, end: Vec2, route: ConnectorRoute | undefined, bend?: Vec2): Vec2 {
  const kind = migrateRoute(route);
  if (kind === "curve") {
    return bend ?? { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  }
  if (kind === "z") {
    const path = routedArrowPath(start, end, "z", bend);
    const a = path[1];
    const b = path[2];
    if (a && b) return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }
  return { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
}

export function applyBend(
  _start: Vec2,
  _end: Vec2,
  route: ConnectorRoute | undefined,
  wx: number,
  wy: number,
): { route: ConnectorRoute; bend: Vec2 } {
  const kind = migrateRoute(route);
  if (kind === "z") {
    return { route: "z", bend: { x: snapScalar(wx, scene.camera.scale, false), y: wy } };
  }
  return { route: "curve", bend: { x: wx, y: wy } };
}

/**
 * Shift a connector's own geometry. Bound ends are owned by their shapes and deliberately
 * left alone — they re-resolve from the shape on the next paint.
 */
export function translateConnector(connector: Connector, dx: number, dy: number): void {
  if (!connector.fromId && connector.start) {
    connector.start = { x: connector.start.x + dx, y: connector.start.y + dy };
  }
  if (!connector.toId && connector.end) {
    connector.end = { x: connector.end.x + dx, y: connector.end.y + dy };
  }
  if (connector.bend) {
    connector.bend = { x: connector.bend.x + dx, y: connector.bend.y + dy };
  }
}

export function defaultCurveBend(start: Vec2, end: Vec2): Vec2 {
  const mx = (start.x + end.x) / 2;
  const my = (start.y + end.y) / 2;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy) || 1;
  const offset = Math.min(56, Math.max(24, len * 0.2));
  return { x: mx - (dy / len) * offset, y: my + (dx / len) * offset };
}

export function applyRouteStyle(
  start: Vec2,
  end: Vec2,
  next: ConnectorRoute,
  current?: ConnectorRoute,
  existing?: Vec2,
): { route: ConnectorRoute; bend?: Vec2 } {
  const kind = migrateRoute(next);
  if (kind === "straight") return { route: "straight" };
  if (kind === "curve") {
    const keep = migrateRoute(current) === "curve" && existing;
    return { route: "curve", bend: keep ? existing : defaultCurveBend(start, end) };
  }
  return { route: "z", bend: migrateRoute(current) === "z" ? existing : undefined };
}
