import { arrowShapePath, connectorPath } from "./connectors";
import { isLocked } from "./element";
import { distPointToSegment, rotatePoint, rotationOf } from "./geom";
import { inkStylePad, lineStyleOf } from "./inkStyle";
import { pointHitsShape } from "./recognize";
import { shapeCenter, strokeCenter } from "./shapes";
import { spatialAt } from "./spatial";
import type { Connector, Shape, Stroke } from "./types";

export { distPointToSegment };

export function hitTestStroke(
  stroke: Stroke,
  x: number,
  y: number,
  extra = 0,
): boolean {
  const pad = stroke.size / 2 + inkStylePad(lineStyleOf(stroke), stroke.size) + extra;
  const [minX, minY, maxX, maxY] = stroke.bbox;
  if (x < minX - extra || y < minY - extra || x > maxX + extra || y > maxY + extra) {
    return false;
  }

  const c = strokeCenter(stroke);
  const local = rotatePoint(x, y, c.x, c.y, -rotationOf(stroke));
  x = local.x;
  y = local.y;

  const pts = stroke.points;
  if (pts.length === 0) return false;
  if (pts.length === 1) {
    const only = pts[0];
    return only !== undefined && Math.hypot(x - only.x, y - only.y) <= pad;
  }

  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (!a || !b) continue;
    if (distPointToSegment(x, y, a.x, a.y, b.x, b.y) <= pad) return true;
  }
  return false;
}

/** Top-most hit, or -1. */
export function hitTestStrokes(
  strokes: readonly Stroke[],
  x: number,
  y: number,
  extra = 0,
): number {
  const nearby = spatialAt(x, y, Math.max(48, extra * 2));
  for (let i = strokes.length - 1; i >= 0; i--) {
    const stroke = strokes[i];
    if (!stroke || isLocked(stroke)) continue;
    if (nearby.size > 0 && !nearby.has(stroke.id)) continue;
    if (hitTestStroke(stroke, x, y, extra)) return i;
  }
  return -1;
}

export function hitTestShape(shape: Shape, x: number, y: number, extra = 0): boolean {
  const c = shapeCenter(shape);
  const local = rotatePoint(x, y, c.x, c.y, -rotationOf(shape));
  x = local.x;
  y = local.y;
  const pad = shape.size / 2 + extra;
  if (shape.kind === "circle") {
    const nx = (x - shape.cx) / Math.max(1, shape.rx);
    const ny = (y - shape.cy) / Math.max(1, shape.ry);
    const d = Math.hypot(nx, ny);
    return Math.abs(d - 1) * Math.max(shape.rx, shape.ry) <= pad || d <= 1;
  }
  if (shape.kind === "arrow") {
    const pts = arrowShapePath(shape);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      if (!a || !b) continue;
      if (distPointToSegment(x, y, a.x, a.y, b.x, b.y) <= pad) return true;
    }
    return false;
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
      x >= shape.x - pad &&
      x <= shape.x + shape.w + pad &&
      y >= shape.y - pad &&
      y <= shape.y + shape.h + pad
    );
  }
  if (shape.kind !== "polygon") return pointHitsShape(shape, x, y, pad * 0.35);
  for (let i = 0; i < shape.vertices.length; i++) {
    const a = shape.vertices[i];
    const b = shape.vertices[(i + 1) % shape.vertices.length];
    if (!a || !b) continue;
    if (distPointToSegment(x, y, a.x, a.y, b.x, b.y) <= pad) return true;
  }
  return pointHitsShape(shape, x, y, pad * 0.35);
}

export function hitTestShapes(shapes: readonly Shape[], x: number, y: number, extra = 0): number {
  const nearby = spatialAt(x, y, Math.max(48, extra * 2));
  for (let i = shapes.length - 1; i >= 0; i--) {
    const shape = shapes[i];
    if (!shape || isLocked(shape)) {
      // #region agent log
      if (shape && isLocked(shape) && hitTestShape(shape, x, y, extra)) fetch("http://127.0.0.1:7492/ingest/a1c36740-69e3-4ac3-bc50-342eb97292c8",{method:"POST",headers:{"Content-Type":"application/json","X-Debug-Session-Id":"3bf319"},body:JSON.stringify({sessionId:"3bf319",runId:"pre-fix",hypothesisId:"C",location:"hit.ts:hitTestShapes",message:"skipped locked shape that was under pointer",data:{id:shape.id,x,y},timestamp:Date.now()})}).catch(()=>{});
      // #endregion
      continue;
    }
    if (nearby.size > 0 && !nearby.has(shape.id)) continue;
    if (hitTestShape(shape, x, y, extra)) return i;
  }
  return -1;
}

export function hitTestConnector(
  connector: Connector,
  x: number,
  y: number,
  extra = 0,
): boolean {
  const pts = connectorPath(connector);
  if (!pts || pts.length < 2) return false;
  const pad = connector.size / 2 + extra;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (!a || !b) continue;
    if (distPointToSegment(x, y, a.x, a.y, b.x, b.y) <= pad) return true;
  }
  return false;
}

export function hitTestConnectors(
  connectors: readonly Connector[],
  x: number,
  y: number,
  extra = 0,
): number {
  const nearby = spatialAt(x, y, Math.max(48, extra * 2));
  for (let i = connectors.length - 1; i >= 0; i--) {
    const connector = connectors[i];
    if (!connector || isLocked(connector)) continue;
    if (nearby.size > 0 && !nearby.has(connector.id)) continue;
    if (hitTestConnector(connector, x, y, extra)) return i;
  }
  return -1;
}
