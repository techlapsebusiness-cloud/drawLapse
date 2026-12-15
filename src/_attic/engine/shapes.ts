import { arrowShapePath, defaultCurveBend } from "./connectors";
import { rotatePoint, rotationOf } from "./geom";
import { arrowMinWorld, imagePlaceSize, isTapExtent, placeBoxFor } from "./placeSize";
import { newStrokeId, scene } from "./scene";
import { ARCH_STAMP_H, ARCH_STAMP_W, snapPoint } from "./snap";
import { resolveStampKind, stampLabel } from "./stamps";
import { strokeBboxPad } from "./inkStyle";
import type { ConnectorRoute, FillMode, Shape, ShapeKind, StampKind, StampStyle, Stroke, Vec2 } from "./types";

export const SHAPE_TOOLS: ShapeKind[] = [
  "circle",
  "rect",
  "triangle",
  "diamond",
  "cylinder",
  "arrow",
  "note",
  "text",
  "frame",
  "stamp",
  "image",
];

export function isShapeTool(tool: string): tool is ShapeKind {
  return (SHAPE_TOOLS as string[]).includes(tool);
}

export function dragBox(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  equal: boolean,
): { x: number; y: number; w: number; h: number } {
  let w = Math.abs(x1 - x0);
  let h = Math.abs(y1 - y0);
  if (equal) {
    const s = Math.max(w, h, 4);
    w = s;
    h = s;
  }
  const x = x1 >= x0 ? x0 : x0 - w;
  const y = y1 >= y0 ? y0 : y0 - h;
  return { x, y, w: Math.max(4, w), h: Math.max(4, h) };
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

export function shapeCenter(shape: Shape): Vec2 {
  const r = shapeLocalRect(shape);
  return { x: r.cx, y: r.cy };
}

export function strokeCenter(stroke: Stroke): Vec2 {
  if (stroke.points.length === 0) return { x: 0, y: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of stroke.points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

export type LocalRect = { cx: number; cy: number; w: number; h: number };

export function shapeLocalRect(shape: Shape): LocalRect {
  if (shape.kind === "circle") {
    return { cx: shape.cx, cy: shape.cy, w: Math.max(8, shape.rx * 2), h: Math.max(8, shape.ry * 2) };
  }
  if (shape.kind === "arrow") {
    const pts = arrowShapePath(shape);
    if (shape.bend) pts.push(shape.bend);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return {
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
      w: Math.max(8, maxX - minX),
      h: Math.max(8, maxY - minY),
    };
  }
  if (shape.kind === "polygon") {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const v of shape.vertices) {
      if (v.x < minX) minX = v.x;
      if (v.y < minY) minY = v.y;
      if (v.x > maxX) maxX = v.x;
      if (v.y > maxY) maxY = v.y;
    }
    return {
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
      w: Math.max(8, maxX - minX),
      h: Math.max(8, maxY - minY),
    };
  }
  return {
    cx: shape.x + shape.w / 2,
    cy: shape.y + shape.h / 2,
    w: Math.max(8, shape.w),
    h: Math.max(8, shape.h),
  };
}

export function strokeLocalRect(stroke: Stroke): LocalRect {
  const c = strokeCenter(stroke);
  if (stroke.points.length === 0) return { cx: c.x, cy: c.y, w: 8, h: 8 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of stroke.points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    cx: c.x,
    cy: c.y,
    w: Math.max(8, maxX - minX),
    h: Math.max(8, maxY - minY),
  };
}

function rotatedAabb(
  points: readonly Vec2[],
  cx: number,
  cy: number,
  angle: number,
  pad: number,
): [number, number, number, number] {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    const q = rotatePoint(p.x, p.y, cx, cy, angle);
    if (q.x < minX) minX = q.x;
    if (q.y < minY) minY = q.y;
    if (q.x > maxX) maxX = q.x;
    if (q.y > maxY) maxY = q.y;
  }
  return padBbox(minX, minY, maxX, maxY, pad);
}

export function refreshShapeBbox(shape: Shape): void {
  const pad = shape.size;
  const angle = rotationOf(shape);
  const c = shapeCenter(shape);
  if (shape.kind === "circle") {
    shape.bbox = rotatedAabb(
      [
        { x: shape.cx - shape.rx, y: shape.cy - shape.ry },
        { x: shape.cx + shape.rx, y: shape.cy - shape.ry },
        { x: shape.cx + shape.rx, y: shape.cy + shape.ry },
        { x: shape.cx - shape.rx, y: shape.cy + shape.ry },
      ],
      c.x,
      c.y,
      angle,
      pad,
    );
    return;
  }
  if (shape.kind === "arrow") {
    const pts = arrowShapePath(shape);
    if (shape.bend) pts.push(shape.bend);
    shape.bbox = rotatedAabb(pts, c.x, c.y, angle, pad);
    return;
  }
  if (shape.kind === "polygon") {
    shape.bbox = rotatedAabb(shape.vertices, c.x, c.y, angle, pad);
    return;
  }
  shape.bbox = rotatedAabb(
    [
      { x: shape.x, y: shape.y },
      { x: shape.x + shape.w, y: shape.y },
      { x: shape.x + shape.w, y: shape.y + shape.h },
      { x: shape.x, y: shape.y + shape.h },
    ],
    c.x,
    c.y,
    angle,
    pad,
  );
}

export function refreshStrokeBbox(stroke: Stroke): void {
  const c = strokeCenter(stroke);
  stroke.bbox = rotatedAabb(
    stroke.points,
    c.x,
    c.y,
    rotationOf(stroke),
    strokeBboxPad(stroke),
  );
}

function triangleVerts(x: number, y: number, w: number, h: number): Vec2[] {
  return [
    { x: x + w / 2, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
}

function diamondVerts(x: number, y: number, w: number, h: number): Vec2[] {
  return [
    { x: x + w / 2, y },
    { x: x + w, y: y + h / 2 },
    { x: x + w / 2, y: y + h },
    { x, y: y + h / 2 },
  ];
}

export function createShapeFromBox(
  kind: ShapeKind,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  size: number,
  equal: boolean,
  extras?: {
    fill?: FillMode;
    stamp?: StampKind;
    stampStyle?: StampStyle;
    route?: ConnectorRoute;
    src?: string;
    naturalW?: number;
    naturalH?: number;
    snap?: boolean;
  },
): Shape | null {
  if (kind === "image") {
    if (!extras?.src) return null;
    const aspect =
      extras.naturalW && extras.naturalH && extras.naturalH > 0
        ? extras.naturalW / extras.naturalH
        : 4 / 3;
    let w = Math.abs(x1 - x0);
    let h = Math.abs(y1 - y0);
    if (isTapExtent(w, h)) {
      const placed = imagePlaceSize(extras.naturalW ?? 320, extras.naturalH ?? 240);
      w = placed.w;
      h = placed.h;
    } else if (w / aspect >= h) {
      h = w / aspect;
    } else {
      w = h * aspect;
    }
    const x = x1 >= x0 ? x0 : x0 - w;
    const y = y1 >= y0 ? y0 : y0 - h;
    const shape: Shape = {
      id: newStrokeId(),
      kind: "image",
      color,
      size,
      x,
      y,
      w,
      h,
      src: extras.src,
      naturalW: extras.naturalW,
      naturalH: extras.naturalH,
      bbox: [0, 0, 0, 0],
    };
    refreshShapeBbox(shape);
    return shape;
  }
  if (kind === "arrow") {
    const dx = x1 - x0;
    const dy = y1 - y0;
    if (Math.hypot(dx, dy) < arrowMinWorld()) return null;
    const route = extras?.route ?? "straight";
    const shape: Shape = {
      id: newStrokeId(),
      kind: "arrow",
      color,
      size,
      fill: extras?.fill,
      x0,
      y0,
      x1,
      y1,
      route,
      bend: route === "curve" ? defaultCurveBend({ x: x0, y: y0 }, { x: x1, y: y1 }) : undefined,
      bbox: [0, 0, 0, 0],
    };
    refreshShapeBbox(shape);
    return shape;
  }

  const box = dragBox(x0, y0, x1, y1, equal);
  if (isTapExtent(box.w, box.h)) {
    const placed = placeBoxFor(kind, { stampStyle: extras?.stampStyle, equal });
    box.w = placed.w;
    box.h = placed.h;
  }
  if (isTapExtent(box.w, box.h)) return null;
  const archStamp = kind === "stamp" && extras?.stampStyle === "arch";
  if (extras?.snap !== false && !archStamp) {
    box.x = Math.round(box.x / 8) * 8;
    box.y = Math.round(box.y / 8) * 8;
    box.w = Math.max(8, Math.round(box.w / 8) * 8);
    box.h = Math.max(8, Math.round(box.h / 8) * 8);
  }

  if (kind === "circle") {
    const shape: Shape = {
      id: newStrokeId(),
      kind: "circle",
      color,
      size,
      fill: extras?.fill,
      cx: box.x + box.w / 2,
      cy: box.y + box.h / 2,
      rx: Math.max(4, box.w / 2),
      ry: Math.max(4, box.h / 2),
      bbox: [0, 0, 0, 0],
    };
    refreshShapeBbox(shape);
    return shape;
  }

  if (kind === "rect" || kind === "cylinder" || kind === "note" || kind === "text" || kind === "frame" || kind === "stamp") {
    const arch = kind === "stamp" && extras?.stampStyle === "arch";
    const stamp = kind === "stamp" ? resolveStampKind(extras?.stamp, arch ? "server" : "hex") : undefined;
    const fill = kind === "note" || kind === "frame" ? "tint" : arch ? (extras?.fill ?? "tint") : extras?.fill;
    const shape: Shape = {
      id: newStrokeId(),
      kind,
      color: kind === "note" ? "#c9a227" : color,
      size,
      fill,
      stamp,
      stampStyle: arch ? "arch" : undefined,
      text:
        kind === "frame"
          ? "Frame"
          : kind === "note" || kind === "text"
            ? ""
            : arch
              ? stampLabel(stamp)
              : undefined,
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h,
      bbox: [0, 0, 0, 0],
    };
    if (arch && shape.kind === "stamp") {
      shape.w = ARCH_STAMP_W;
      shape.h = ARCH_STAMP_H;
      if (extras?.snap !== false) {
        const snapped = snapPoint(shape.x, shape.y, scene.camera.scale, false);
        shape.x = snapped.x;
        shape.y = snapped.y;
      }
    }
    refreshShapeBbox(shape);
    return shape;
  }

  const vertices = kind === "triangle" ? triangleVerts(box.x, box.y, box.w, box.h) : diamondVerts(box.x, box.y, box.w, box.h);
  const shape: Shape = {
    id: newStrokeId(),
    kind: "polygon",
    color,
    size,
    fill: extras?.fill,
    vertices,
    bbox: [0, 0, 0, 0],
  };
  refreshShapeBbox(shape);
  return shape;
}

export function translateShape(shape: Shape, dx: number, dy: number): void {
  if (shape.kind === "circle") {
    shape.cx += dx;
    shape.cy += dy;
  } else if (shape.kind === "arrow") {
    shape.x0 += dx;
    shape.y0 += dy;
    shape.x1 += dx;
    shape.y1 += dy;
    if (shape.bend) {
      shape.bend.x += dx;
      shape.bend.y += dy;
    }
  } else if (shape.kind === "polygon") {
    for (const v of shape.vertices) {
      v.x += dx;
      v.y += dy;
    }
  } else {
    shape.x += dx;
    shape.y += dy;
  }
  refreshShapeBbox(shape);
}

export function translateStroke(stroke: Stroke, dx: number, dy: number): void {
  for (const p of stroke.points) {
    p.x += dx;
    p.y += dy;
  }
  refreshStrokeBbox(stroke);
}

export function rotateShapeAround(shape: Shape, cx: number, cy: number, angle: number): void {
  if (angle === 0) return;
  const c = shapeCenter(shape);
  const next = rotatePoint(c.x, c.y, cx, cy, angle);
  translateShape(shape, next.x - c.x, next.y - c.y);
  shape.rotation = rotationOf(shape) + angle;
  refreshShapeBbox(shape);
}

export function rotateStrokeAround(stroke: Stroke, cx: number, cy: number, angle: number): void {
  if (angle === 0) return;
  const c = strokeCenter(stroke);
  const next = rotatePoint(c.x, c.y, cx, cy, angle);
  translateStroke(stroke, next.x - c.x, next.y - c.y);
  stroke.rotation = rotationOf(stroke) + angle;
  refreshStrokeBbox(stroke);
}
