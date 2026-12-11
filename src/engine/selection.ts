import {
  applyBend,
  applyRouteStyle,
  bendHandlePos,
  connectorBbox,
  connectorEnds,
  connectorPath,
  translateConnector,
} from "./connectors";
import { boxOverlapsPolygon, pointInPolygon, polylineLength, rotatePoint, rotationOf } from "./geom";
import { exitGroups, expandToGroups, groupIdMap, remapGroupIds } from "./groups";
import { internShapeImages } from "./imageIntern";
import { pruneImageCache } from "./images";
import { isLocked } from "./element";
import { pushOp } from "./history";
import { clearPathFocus } from "./pathFocus";
import { resolveBindEnd } from "./recognize";
import { computeBbox, getConnectorById, getShapeById, markPaperDirty, markSelectionChanged, newStrokeId, scene } from "./scene";
import {
  refreshShapeBbox,
  refreshStrokeBbox,
  rotateShapeAround,
  rotateStrokeAround,
  shapeCenter,
  shapeLocalRect,
  strokeCenter,
  strokeLocalRect,
  translateShape,
  translateStroke,
} from "./shapes";
import { stampLabel } from "./stamps";
import { fitTextShape, relayoutTextEditor } from "./text";
import { useUI } from "../ui/store";
import type { Connector, SceneItem, Shape, StampKind, Stroke, TextStyle } from "./types";

export type Handle =
  | "nw"
  | "n"
  | "ne"
  | "e"
  | "se"
  | "s"
  | "sw"
  | "w"
  | "rotate"
  | "delete"
  | "edit"
  | "bend"
  | "from"
  | "to";

export const CLIPBOARD_MIME = "application/x-drawlapse+json";

export type Box = { x: number; y: number; w: number; h: number };

export const SELECTION_PAD_PX = 6;
export const HANDLE_HIT_PX = 8;

function clone<T>(value: T): T {
  const copy = structuredClone(value);
  internShapeImages(copy);
  return copy;
}

export function isSelected(id: string): boolean {
  return scene.selectedIds.includes(id);
}

export function clearSelection(): void {
  clearPathFocus();
  exitGroups();
  if (scene.selectedIds.length === 0) return;
  scene.selectedIds = [];
  useUI.getState().setSelectionEditOpen(false);
  markSelectionChanged();
  markPaperDirty();
}

export function setSelection(ids: string[], additive = false): void {
  if (additive) {
    const set = new Set(scene.selectedIds);
    for (const id of ids) {
      if (set.has(id)) set.delete(id);
      else set.add(id);
    }
    scene.selectedIds = [...set];
  } else {
    scene.selectedIds = [...new Set(ids)];
  }
  useUI.getState().setSelectionEditOpen(false);
  markSelectionChanged();
  markPaperDirty();
  if (scene.selectedIds.length === 0) clearPathFocus();
}

export function selectedShapes(): Shape[] {
  const ids = new Set(scene.selectedIds);
  return scene.shapes.filter((s) => ids.has(s.id));
}

export function selectedStrokes(): Stroke[] {
  const ids = new Set(scene.selectedIds);
  return scene.strokes.filter((s) => ids.has(s.id));
}

export function selectedConnectors() {
  const ids = new Set(scene.selectedIds);
  return scene.connectors.filter((c) => ids.has(c.id));
}

function frameExtras(): { shapes: Shape[]; strokes: Stroke[] } {
  const ids = new Set(scene.selectedIds);
  const shapes: Shape[] = [];
  const strokes: Stroke[] = [];
  const seen = new Set<string>();
  for (const shape of selectedShapes()) {
    if (shape.kind !== "frame") continue;
    for (const child of scene.shapes) {
      if (child.frameId !== shape.id || ids.has(child.id) || seen.has(child.id)) continue;
      seen.add(child.id);
      shapes.push(child);
    }
    for (const stroke of scene.strokes) {
      if (stroke.frameId !== shape.id || ids.has(stroke.id) || seen.has(stroke.id)) continue;
      seen.add(stroke.id);
      strokes.push(stroke);
    }
  }
  return { shapes, strokes };
}

export function itemBbox(item: Shape | Stroke): [number, number, number, number] {
  return item.bbox;
}

export function selectionBounds(): Box | null {
  const items: Array<{ bbox: [number, number, number, number] }> = [
    ...selectedShapes(),
    ...selectedStrokes(),
  ];
  for (const connector of selectedConnectors()) {
    const box = connectorBbox(connector);
    if (box) items.push({ bbox: box });
  }
  if (items.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const item of items) {
    const [x0, y0, x1, y1] = item.bbox;
    if (x0 < minX) minX = x0;
    if (y0 < minY) minY = y0;
    if (x1 > maxX) maxX = x1;
    if (y1 > maxY) maxY = y1;
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

function boxesIntersect(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function selectInRect(box: Box, additive: boolean): void {
  const ids: string[] = [];
  for (const shape of scene.shapes) {
    const [x0, y0, x1, y1] = shape.bbox;
    if (boxesIntersect(box, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 })) ids.push(shape.id);
  }
  for (const stroke of scene.strokes) {
    const [x0, y0, x1, y1] = stroke.bbox;
    if (boxesIntersect(box, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 })) ids.push(stroke.id);
  }
  for (const connector of scene.connectors) {
    const bbox = connectorBbox(connector);
    if (!bbox) continue;
    const [x0, y0, x1, y1] = bbox;
    if (boxesIntersect(box, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 })) ids.push(connector.id);
  }
  const picked = expandToGroups(ids);
  if (!additive) {
    setSelection(picked);
    return;
  }
  const set = new Set(scene.selectedIds);
  for (const id of picked) set.add(id);
  scene.selectedIds = [...set];
  markSelectionChanged();
  markPaperDirty();
}

const LASSO_MIN = 4;

function bboxBox(bbox: [number, number, number, number]): Box {
  return { x: bbox[0], y: bbox[1], w: bbox[2] - bbox[0], h: bbox[3] - bbox[1] };
}

function polyAabb(poly: readonly { x: number; y: number }[]): Box | null {
  if (poly.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

function samplesHitPoly(samples: readonly { x: number; y: number }[], poly: readonly { x: number; y: number }[]): boolean {
  for (const p of samples) {
    if (pointInPolygon(p.x, p.y, poly)) return true;
  }
  return false;
}

export function selectInLasso(points: readonly { x: number; y: number }[], additive: boolean): void {
  if (points.length < 3 || polylineLength(points, true) < LASSO_MIN) return;
  const ring = points.map((p) => ({ x: p.x, y: p.y }));
  const hull = polyAabb(ring);
  if (!hull) return;
  const ids: string[] = [];
  for (const shape of scene.shapes) {
    const box = bboxBox(shape.bbox);
    if (boxesIntersect(hull, box) && boxOverlapsPolygon(box, ring)) ids.push(shape.id);
  }
  for (const stroke of scene.strokes) {
    const box = bboxBox(stroke.bbox);
    if (!boxesIntersect(hull, box)) continue;
    if (boxOverlapsPolygon(box, ring)) {
      ids.push(stroke.id);
      continue;
    }
    const c = strokeCenter(stroke);
    const angle = rotationOf(stroke);
    const samples =
      angle === 0
        ? stroke.points
        : stroke.points.map((p) => rotatePoint(p.x, p.y, c.x, c.y, angle));
    if (samplesHitPoly(samples, ring)) ids.push(stroke.id);
  }
  for (const connector of scene.connectors) {
    const bbox = connectorBbox(connector);
    if (!bbox) continue;
    const box = bboxBox(bbox);
    if (!boxesIntersect(hull, box)) continue;
    if (boxOverlapsPolygon(box, ring)) {
      ids.push(connector.id);
      continue;
    }
    const path = connectorPath(connector);
    if (path && samplesHitPoly(path, ring)) ids.push(connector.id);
  }
  const picked = expandToGroups(ids);
  if (!additive) {
    setSelection(picked);
    return;
  }
  const set = new Set(scene.selectedIds);
  for (const id of picked) set.add(id);
  scene.selectedIds = [...set];
  markSelectionChanged();
  markPaperDirty();
}

/**
 * Only connectors with at least one free end can be dragged. A fully bound connector is
 * positioned by its shapes, so moving it on its own would be undone on the next paint.
 */
function movableConnectors(): Connector[] {
  return selectedConnectors().filter((c) => !c.fromId || !c.toId);
}

export function selectionIsLocked(): boolean {
  const items = [...selectedShapes(), ...selectedStrokes(), ...selectedConnectors()];
  return items.length > 0 && items.every(isLocked);
}

export function toggleLockSelection(): void {
  const before = snapshotSelection();
  if (before.length === 0) return;
  const next = !selectionIsLocked();
  for (const shape of selectedShapes()) shape.locked = next || undefined;
  for (const stroke of selectedStrokes()) stroke.locked = next || undefined;
  for (const connector of selectedConnectors()) connector.locked = next || undefined;
  for (const item of [...selectedShapes(), ...selectedStrokes(), ...selectedConnectors()]) {
    if (!item.locked) delete item.locked;
  }
  pushOp({ type: "mutate", before, after: snapshotSelection() });
  markPaperDirty();
  markSelectionChanged();
}

export function translateSelection(dx: number, dy: number): void {
  if (selectionIsLocked()) return;
  const extra = frameExtras();
  for (const shape of selectedShapes()) if (!isLocked(shape)) translateShape(shape, dx, dy);
  for (const shape of extra.shapes) if (!isLocked(shape)) translateShape(shape, dx, dy);
  for (const stroke of selectedStrokes()) if (!isLocked(stroke)) translateStroke(stroke, dx, dy);
  for (const stroke of extra.strokes) if (!isLocked(stroke)) translateStroke(stroke, dx, dy);
  for (const connector of movableConnectors()) if (!isLocked(connector)) translateConnector(connector, dx, dy);
}

export function selectedMoveParts(
  dx: number,
  dy: number,
): { id: string; bucket: "shapes" | "strokes" | "connectors"; dx: number; dy: number }[] {
  const extra = frameExtras();
  return [
    ...selectedShapes().map((s) => ({ id: s.id, bucket: "shapes" as const, dx, dy })),
    ...extra.shapes.map((s) => ({ id: s.id, bucket: "shapes" as const, dx, dy })),
    ...selectedStrokes().map((s) => ({ id: s.id, bucket: "strokes" as const, dx, dy })),
    ...extra.strokes.map((s) => ({ id: s.id, bucket: "strokes" as const, dx, dy })),
    ...movableConnectors().map((c) => ({ id: c.id, bucket: "connectors" as const, dx, dy })),
  ];
}

export function snapshotByIds(ids: readonly string[]): SceneItem[] {
  const set = new Set(ids);
  const items: SceneItem[] = [];
  for (const shape of scene.shapes) {
    if (set.has(shape.id)) items.push({ bucket: "shapes", value: clone(shape) });
  }
  for (const stroke of scene.strokes) {
    if (set.has(stroke.id)) items.push({ bucket: "strokes", value: clone(stroke) });
  }
  for (const connector of scene.connectors) {
    if (set.has(connector.id)) items.push({ bucket: "connectors", value: clone(connector) });
  }
  return items;
}

function mapPoint(x: number, y: number, from: Box, to: Box): { x: number; y: number } {
  const sx = from.w === 0 ? 1 : to.w / from.w;
  const sy = from.h === 0 ? 1 : to.h / from.h;
  return { x: to.x + (x - from.x) * sx, y: to.y + (y - from.y) * sy };
}

export function scaleShape(shape: Shape, from: Box, to: Box): void {
  const sx = from.w === 0 ? 1 : to.w / from.w;
  const sy = from.h === 0 ? 1 : to.h / from.h;
  if (shape.kind === "circle") {
    const c = mapPoint(shape.cx, shape.cy, from, to);
    shape.cx = c.x;
    shape.cy = c.y;
    shape.rx = Math.max(4, Math.abs(shape.rx * sx));
    shape.ry = Math.max(4, Math.abs(shape.ry * sy));
  } else if (shape.kind === "arrow") {
    const a = mapPoint(shape.x0, shape.y0, from, to);
    const b = mapPoint(shape.x1, shape.y1, from, to);
    shape.x0 = a.x;
    shape.y0 = a.y;
    shape.x1 = b.x;
    shape.y1 = b.y;
    if (shape.bend) {
      const c = mapPoint(shape.bend.x, shape.bend.y, from, to);
      shape.bend = c;
    }
  } else if (shape.kind === "polygon") {
    for (const v of shape.vertices) {
      const p = mapPoint(v.x, v.y, from, to);
      v.x = p.x;
      v.y = p.y;
    }
  } else {
    const p0 = mapPoint(shape.x, shape.y, from, to);
    const p1 = mapPoint(shape.x + shape.w, shape.y + shape.h, from, to);
    shape.x = Math.min(p0.x, p1.x);
    shape.y = Math.min(p0.y, p1.y);
    shape.w = Math.max(8, Math.abs(p1.x - p0.x));
    shape.h = Math.max(8, Math.abs(p1.y - p0.y));
  }
  refreshShapeBbox(shape);
}

export function scaleStroke(stroke: Stroke, from: Box, to: Box): void {
  for (const p of stroke.points) {
    const n = mapPoint(p.x, p.y, from, to);
    p.x = n.x;
    p.y = n.y;
  }
  stroke.bbox = computeBbox(stroke.points, stroke.size);
  refreshStrokeBbox(stroke);
}

function groupScale(from: Box, to: Box): number {
  return Math.hypot(to.w, to.h) / Math.max(1e-6, Math.hypot(from.w, from.h));
}

/** Keep each primitive's proportions; only the layout follows the group box. */
function scaleShapeUniform(shape: Shape, from: Box, to: Box): void {
  const s = groupScale(from, to);
  const c = shapeCenter(shape);
  const nc = mapPoint(c.x, c.y, from, to);
  if (shape.kind === "circle") {
    shape.rx = Math.max(4, Math.abs(shape.rx * s));
    shape.ry = Math.max(4, Math.abs(shape.ry * s));
    shape.cx = nc.x;
    shape.cy = nc.y;
  } else if (shape.kind === "arrow") {
    shape.x0 = nc.x + (shape.x0 - c.x) * s;
    shape.y0 = nc.y + (shape.y0 - c.y) * s;
    shape.x1 = nc.x + (shape.x1 - c.x) * s;
    shape.y1 = nc.y + (shape.y1 - c.y) * s;
    if (shape.bend) {
      shape.bend = {
        x: nc.x + (shape.bend.x - c.x) * s,
        y: nc.y + (shape.bend.y - c.y) * s,
      };
    }
  } else if (shape.kind === "polygon") {
    for (const v of shape.vertices) {
      const dx = (v.x - c.x) * s;
      const dy = (v.y - c.y) * s;
      v.x = nc.x + dx;
      v.y = nc.y + dy;
    }
  } else {
    const w = Math.max(8, Math.abs(shape.w * s));
    const h = Math.max(8, Math.abs(shape.h * s));
    shape.x = nc.x - w / 2;
    shape.y = nc.y - h / 2;
    shape.w = w;
    shape.h = h;
  }
  refreshShapeBbox(shape);
}

function scaleStrokeUniform(stroke: Stroke, from: Box, to: Box): void {
  const s = groupScale(from, to);
  const c = strokeCenter(stroke);
  const nc = mapPoint(c.x, c.y, from, to);
  for (const p of stroke.points) {
    p.x = nc.x + (p.x - c.x) * s;
    p.y = nc.y + (p.y - c.y) * s;
  }
  refreshStrokeBbox(stroke);
}

export function scaleSelection(from: Box, to: Box): void {
  const multi = selectedShapes().length + selectedStrokes().length > 1;
  for (const shape of selectedShapes()) {
    if (multi) scaleShapeUniform(shape, from, to);
    else scaleShape(shape, from, to);
  }
  for (const stroke of selectedStrokes()) {
    if (multi) scaleStrokeUniform(stroke, from, to);
    else scaleStroke(stroke, from, to);
  }
}

export function rotateSelection(cx: number, cy: number, angle: number): void {
  if (angle === 0) return;
  for (const shape of selectedShapes()) rotateShapeAround(shape, cx, cy, angle);
  for (const stroke of selectedStrokes()) rotateStrokeAround(stroke, cx, cy, angle);
}

export type Frame = {
  cx: number;
  cy: number;
  w: number;
  h: number;
  angle: number;
};

export function selectionFrame(cameraScale: number): Frame | null {
  if (scene.rotateFrame) return scene.rotateFrame;
  const shapes = selectedShapes();
  const strokes = selectedStrokes();
  const count = shapes.length + strokes.length;
  if (count === 0) {
    const box = paddedSelectionBounds(cameraScale);
    if (!box) return null;
    return { cx: box.x + box.w / 2, cy: box.y + box.h / 2, w: box.w, h: box.h, angle: 0 };
  }
  const pad = SELECTION_PAD_PX / cameraScale;

  if (count === 1) {
    const shape = shapes[0];
    const stroke = strokes[0];
    const local = shape ? shapeLocalRect(shape) : strokeLocalRect(stroke!);
    const item = shape ?? stroke;
    return {
      cx: local.cx,
      cy: local.cy,
      w: local.w + pad * 2,
      h: local.h + pad * 2,
      angle: item ? rotationOf(item) : 0,
    };
  }

  const box = paddedSelectionBounds(cameraScale);
  if (!box) return null;
  return { cx: box.x + box.w / 2, cy: box.y + box.h / 2, w: box.w, h: box.h, angle: 0 };
}

export function frameToLocal(wx: number, wy: number, frame: Frame): { x: number; y: number } {
  return rotatePoint(wx, wy, frame.cx, frame.cy, -frame.angle);
}

export function frameFromLocal(lx: number, ly: number, frame: Frame): { x: number; y: number } {
  return rotatePoint(lx, ly, frame.cx, frame.cy, frame.angle);
}

export function frameCorners(frame: Frame): { x: number; y: number }[] {
  const hx = frame.w / 2;
  const hy = frame.h / 2;
  return [
    frameFromLocal(frame.cx - hx, frame.cy - hy, frame),
    frameFromLocal(frame.cx + hx, frame.cy - hy, frame),
    frameFromLocal(frame.cx + hx, frame.cy + hy, frame),
    frameFromLocal(frame.cx - hx, frame.cy + hy, frame),
  ];
}

export function rotateHandlePos(frame: Frame, cameraScale: number): { x: number; y: number } {
  const gap = 22 / cameraScale;
  return frameFromLocal(frame.cx, frame.cy - frame.h / 2 - gap, frame);
}

export function deleteHandlePos(frame: Frame, cameraScale: number): { x: number; y: number } {
  const gap = 26 / cameraScale;
  const spread = 18 / cameraScale;
  return frameFromLocal(frame.cx + spread, frame.cy + frame.h / 2 + gap, frame);
}

export function editHandlePos(frame: Frame, cameraScale: number): { x: number; y: number } {
  const gap = 26 / cameraScale;
  const spread = 18 / cameraScale;
  return frameFromLocal(frame.cx - spread, frame.cy + frame.h / 2 + gap, frame);
}

export function frameTopMid(frame: Frame): { x: number; y: number } {
  return frameFromLocal(frame.cx, frame.cy - frame.h / 2, frame);
}

export function frameLocalBox(frame: Frame): Box {
  return { x: frame.cx - frame.w / 2, y: frame.cy - frame.h / 2, w: frame.w, h: frame.h };
}

/** Unpadded local bounds used as the resize source box. */
export function selectionScaleBox(): Box | null {
  const shapes = selectedShapes();
  const strokes = selectedStrokes();
  const count = shapes.length + strokes.length;
  if (count === 0) return null;
  if (count === 1) {
    const local = shapes[0] ? shapeLocalRect(shapes[0]) : strokeLocalRect(strokes[0]!);
    return { x: local.cx - local.w / 2, y: local.cy - local.h / 2, w: local.w, h: local.h };
  }
  return selectionBounds();
}

export function isConnectorSelection(): boolean {
  return (
    scene.selectedIds.length === 1 &&
    Boolean(scene.connectors.find((c) => c.id === scene.selectedIds[0]))
  );
}

export function isArrowLikeSelection(): boolean {
  if (scene.selectedIds.length !== 1) return false;
  const id = scene.selectedIds[0];
  if (!id) return false;
  if (scene.connectors.some((c) => c.id === id)) return true;
  return scene.shapes.find((s) => s.id === id)?.kind === "arrow";
}

export function selectedBendHandle(): { x: number; y: number } | null {
  if (scene.selectedIds.length !== 1) return null;
  const id = scene.selectedIds[0];
  const connector = scene.connectors.find((c) => c.id === id);
  if (connector) {
    const ends = connectorEnds(connector);
    if (!ends) return null;
    return bendHandlePos(ends.start, ends.end, connector.route, connector.bend);
  }
  const shape = scene.shapes.find((s) => s.id === id);
  if (shape?.kind === "arrow") {
    return bendHandlePos(
      { x: shape.x0, y: shape.y0 },
      { x: shape.x1, y: shape.y1 },
      shape.route,
      shape.bend,
    );
  }
  return null;
}

export function applyArrowBend(wx: number, wy: number): void {
  if (scene.selectedIds.length !== 1) return;
  const id = scene.selectedIds[0];
  const connector = scene.connectors.find((c) => c.id === id);
  if (connector) {
    const ends = connectorEnds(connector);
    if (!ends) return;
    const next = applyBend(ends.start, ends.end, connector.route, wx, wy);
    connector.route = next.route;
    connector.bend = next.bend;
    return;
  }
  const shape = scene.shapes.find((s) => s.id === id);
  if (shape?.kind === "arrow") {
    const next = applyBend(
      { x: shape.x0, y: shape.y0 },
      { x: shape.x1, y: shape.y1 },
      shape.route,
      wx,
      wy,
    );
    shape.route = next.route;
    shape.bend = next.bend;
    refreshShapeBbox(shape);
  }
}

export function resizeCursor(
  handle: Exclude<Handle, "rotate" | "delete" | "edit" | "bend" | "from" | "to">,
  angle: number,
): string {
  const edge =
    handle === "n" || handle === "s" ? 0 : handle === "e" || handle === "w" ? Math.PI / 2 : handle === "nw" || handle === "se" ? Math.PI / 4 : (3 * Math.PI) / 4;
  const dir = ((edge + angle) % Math.PI + Math.PI) % Math.PI;
  if (handle === "n" || handle === "s") return Math.abs(dir) < Math.PI / 4 || dir > (3 * Math.PI) / 4 ? "ns-resize" : "ew-resize";
  if (handle === "e" || handle === "w") return Math.abs(dir - Math.PI / 2) < Math.PI / 4 ? "ew-resize" : "ns-resize";
  const nwse = Math.abs(dir - Math.PI / 4) < Math.abs(dir - (3 * Math.PI) / 4);
  return nwse ? "nwse-resize" : "nesw-resize";
}

export function snapshotSelection(): SceneItem[] {
  const items: SceneItem[] = [];
  for (const shape of selectedShapes()) items.push({ bucket: "shapes", value: clone(shape) });
  for (const stroke of selectedStrokes()) items.push({ bucket: "strokes", value: clone(stroke) });
  for (const connector of selectedConnectors()) {
    items.push({ bucket: "connectors", value: clone(connector) });
  }
  return items;
}

export function paddedSelectionBounds(cameraScale: number): Box | null {
  const box = selectionBounds();
  if (!box) return null;
  const pad = SELECTION_PAD_PX / cameraScale;
  return { x: box.x - pad, y: box.y - pad, w: box.w + pad * 2, h: box.h + pad * 2 };
}

export function pointInBox(wx: number, wy: number, box: Box): boolean {
  return wx >= box.x && wy >= box.y && wx <= box.x + box.w && wy <= box.y + box.h;
}

export function hitsSelection(wx: number, wy: number, cameraScale: number): boolean {
  const frame = selectionFrame(cameraScale);
  if (!frame) return false;
  const local = frameToLocal(wx, wy, frame);
  return (
    Math.abs(local.x - frame.cx) <= frame.w / 2 &&
    Math.abs(local.y - frame.cy) <= frame.h / 2
  );
}

export function selectedEndpointHandles(): { from: { x: number; y: number }; to: { x: number; y: number } } | null {
  if (scene.selectedIds.length !== 1) return null;
  const id = scene.selectedIds[0];
  const connector = scene.connectors.find((c) => c.id === id);
  if (connector) {
    const ends = connectorEnds(connector);
    if (!ends) return null;
    return { from: ends.start, to: ends.end };
  }
  const shape = scene.shapes.find((s) => s.id === id);
  if (shape?.kind === "arrow") return { from: { x: shape.x0, y: shape.y0 }, to: { x: shape.x1, y: shape.y1 } };
  return null;
}

export function handleAt(wx: number, wy: number, cameraScale: number): Handle | null {
  const s = HANDLE_HIT_PX / cameraScale;
  const ends = selectedEndpointHandles();
  if (ends) {
    if (Math.hypot(wx - ends.from.x, wy - ends.from.y) <= s * 1.8) return "from";
    if (Math.hypot(wx - ends.to.x, wy - ends.to.y) <= s * 1.8) return "to";
  }
  const bend = selectedBendHandle();
  if (bend && Math.hypot(wx - bend.x, wy - bend.y) <= s * 1.8) return "bend";
  const frame = selectionFrame(cameraScale);
  if (!frame) return null;
  const rot = rotateHandlePos(frame, cameraScale);
  if (!isArrowLikeSelection() && Math.hypot(wx - rot.x, wy - rot.y) <= s * 1.6) return "rotate";
  const del = deleteHandlePos(frame, cameraScale);
  if (Math.hypot(wx - del.x, wy - del.y) <= s * 2.1) return "delete";
  const edit = editHandlePos(frame, cameraScale);
  if (Math.hypot(wx - edit.x, wy - edit.y) <= s * 2.1) return "edit";
  if (isConnectorSelection()) return null;
  const hx = frame.w / 2;
  const hy = frame.h / 2;
  const local = frameToLocal(wx, wy, frame);
  const spots: { id: Exclude<Handle, "rotate" | "delete" | "edit" | "bend" | "from" | "to">; x: number; y: number }[] = [
    { id: "nw", x: frame.cx - hx, y: frame.cy - hy },
    { id: "n", x: frame.cx, y: frame.cy - hy },
    { id: "ne", x: frame.cx + hx, y: frame.cy - hy },
    { id: "e", x: frame.cx + hx, y: frame.cy },
    { id: "se", x: frame.cx + hx, y: frame.cy + hy },
    { id: "s", x: frame.cx, y: frame.cy + hy },
    { id: "sw", x: frame.cx - hx, y: frame.cy + hy },
    { id: "w", x: frame.cx - hx, y: frame.cy },
  ];
  for (const c of spots) {
    if (Math.abs(local.x - c.x) <= s && Math.abs(local.y - c.y) <= s) return c.id;
  }
  return null;
}

export function handleAnchor(start: Box, handle: Handle): { x: number; y: number } {
  const mx = start.x + start.w / 2;
  const my = start.y + start.h / 2;
  if (handle === "n") return { x: mx, y: start.y };
  if (handle === "s") return { x: mx, y: start.y + start.h };
  if (handle === "e") return { x: start.x + start.w, y: my };
  if (handle === "w") return { x: start.x, y: my };
  return {
    x: handle.includes("w") ? start.x : start.x + start.w,
    y: handle.includes("n") ? start.y : start.y + start.h,
  };
}

export function boxFromHandle(start: Box, handle: Handle, wx: number, wy: number, equal: boolean): Box {
  let x0 = start.x;
  let y0 = start.y;
  let x1 = start.x + start.w;
  let y1 = start.y + start.h;
  const midX = handle === "n" || handle === "s";
  const midY = handle === "e" || handle === "w";
  if (handle === "w" || handle === "nw" || handle === "sw") x0 = wx;
  if (handle === "e" || handle === "ne" || handle === "se") x1 = wx;
  if (handle === "n" || handle === "nw" || handle === "ne") y0 = wy;
  if (handle === "s" || handle === "sw" || handle === "se") y1 = wy;
  let w = Math.max(8, Math.abs(x1 - x0));
  let h = Math.max(8, Math.abs(y1 - y0));
  let x = Math.min(x0, x1);
  let y = Math.min(y0, y1);
  if (equal && start.w > 1e-6 && start.h > 1e-6 && !midX && !midY) {
    const aspect = start.w / start.h;
    if (w / h > aspect) h = w / aspect;
    else w = h * aspect;
    if (handle.includes("w")) x = (x0 < x1 ? x1 : x0) - w;
    if (handle.includes("n")) y = (y0 < y1 ? y1 : y0) - h;
  }
  return { x, y, w, h };
}

export function applyEndpoint(which: "from" | "to", wx: number, wy: number): void {
  if (scene.selectedIds.length !== 1) return;
  const id = scene.selectedIds[0];
  const hit = resolveBindEnd(scene.shapes, wx, wy);
  const connector = scene.connectors.find((c) => c.id === id);
  if (connector) {
    if (which === "from") {
      if (hit && hit.id !== connector.toId) {
        connector.fromId = hit.id;
        connector.fromFocus = hit.focus;
        delete connector.start;
      } else {
        delete connector.fromId;
        delete connector.fromFocus;
        connector.start = { x: wx, y: wy };
      }
    } else if (hit && hit.id !== connector.fromId) {
      connector.toId = hit.id;
      connector.toFocus = hit.focus;
      delete connector.end;
    } else {
      delete connector.toId;
      delete connector.toFocus;
      connector.end = { x: wx, y: wy };
    }
    return;
  }
  const shape = scene.shapes.find((s) => s.id === id);
  if (shape?.kind === "arrow") {
    if (which === "from") {
      shape.x0 = wx;
      shape.y0 = wy;
    } else {
      shape.x1 = wx;
      shape.y1 = wy;
    }
    refreshShapeBbox(shape);
  }
}

function cloneShape(shape: Shape, dx: number, dy: number): Shape {
  const next = clone(shape);
  next.id = newStrokeId();
  translateShape(next, dx, dy);
  return next;
}

function cloneStroke(stroke: Stroke, dx: number, dy: number): Stroke {
  const next = clone(stroke);
  next.id = newStrokeId();
  translateStroke(next, dx, dy);
  return next;
}

function connectorBelongsTo(connector: Connector, ids: Set<string>): boolean {
  if (ids.has(connector.id)) return true;
  if (connector.fromId && connector.toId) {
    return ids.has(connector.fromId) && ids.has(connector.toId);
  }
  if (connector.fromId) return ids.has(connector.fromId);
  if (connector.toId) return ids.has(connector.toId);
  return false;
}

function remapConnector(
  connector: Connector,
  idMap: Map<string, string>,
  dx: number,
  dy: number,
): Connector | null {
  const from = connector.fromId ? idMap.get(connector.fromId) : undefined;
  const to = connector.toId ? idMap.get(connector.toId) : undefined;
  if (connector.fromId && !from) return null;
  if (connector.toId && !to) return null;
  if (!from && !to && !connector.start && !connector.end) return null;
  return {
    ...connector,
    id: newStrokeId(),
    fromId: from,
    toId: to,
    start:
      !from && connector.start
        ? { x: connector.start.x + dx, y: connector.start.y + dy }
        : connector.start,
    end:
      !to && connector.end
        ? { x: connector.end.x + dx, y: connector.end.y + dy }
        : connector.end,
  };
}

export function duplicateSelection(dx = 24, dy = 24, record = true): SceneItem[] {
  const ids = new Set(scene.selectedIds);
  if (ids.size === 0) return [];
  const added: SceneItem[] = [];
  const idMap = new Map<string, string>();
  const groupMap = groupIdMap(ids);

  for (const shape of scene.shapes) {
    if (!ids.has(shape.id)) continue;
    const copy = cloneShape(shape, dx, dy);
    remapGroupIds(copy, groupMap);
    idMap.set(shape.id, copy.id);
    scene.shapes.push(copy);
    added.push({ bucket: "shapes", value: copy });
  }
  for (const stroke of scene.strokes) {
    if (!ids.has(stroke.id)) continue;
    const copy = cloneStroke(stroke, dx, dy);
    remapGroupIds(copy, groupMap);
    idMap.set(stroke.id, copy.id);
    scene.strokes.push(copy);
    added.push({ bucket: "strokes", value: copy });
  }
  for (const connector of scene.connectors.slice()) {
    if (!connectorBelongsTo(connector, ids)) continue;
    const copy = remapConnector(connector, idMap, dx, dy);
    if (!copy) continue;
    scene.connectors.push(copy);
    added.push({ bucket: "connectors", value: copy });
  }
  if (added.length === 0) return [];
  if (record) pushOp({ type: "addMany", items: added });
  const selected = added
    .filter((item) => item.bucket !== "connectors")
    .map((item) => item.value.id);
  scene.selectedIds =
    selected.length > 0 ? selected : added.map((item) => item.value.id);
  markSelectionChanged();
  markPaperDirty();
  return added;
}

let clipboard: SceneItem[] = [];

function payloadFromClipboard(): string {
  return JSON.stringify({ v: 1, items: clipboard });
}

function writeSystemClipboard(): void {
  if (typeof navigator === "undefined" || !navigator.clipboard?.write) return;
  const json = payloadFromClipboard();
  const parts: Record<string, Blob> = {
    "text/plain": new Blob([json], { type: "text/plain" }),
  };
  try {
    parts[CLIPBOARD_MIME] = new Blob([json], { type: CLIPBOARD_MIME });
  } catch {
    /* some browsers reject custom MIME on ClipboardItem */
  }
  const bounds = selectionBounds();
  const run = async (): Promise<void> => {
    if (bounds && bounds.w > 2 && bounds.h > 2) {
      try {
        const { rasterizeScene } = await import("./export");
        const canvas = rasterizeScene(bounds, 2, "theme", false);
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
        if (blob) parts["image/png"] = blob;
      } catch {
        /* image flavour is best-effort */
      }
    }
    try {
      await navigator.clipboard.write([new ClipboardItem(parts)]);
    } catch {
      try {
        await navigator.clipboard.writeText(json);
      } catch {
        /* keep the in-memory clipboard */
      }
    }
  };
  void run();
}

export function copySelection(): void {
  clipboard = snapshotSelection();
  const ids = new Set(scene.selectedIds);
  const seen = new Set(clipboard.map((item) => item.value.id));
  for (const connector of scene.connectors) {
    if (connectorBelongsTo(connector, ids) && !seen.has(connector.id)) {
      clipboard.push({ bucket: "connectors", value: clone(connector) });
    }
  }
  writeSystemClipboard();
}

export function pasteItems(items: SceneItem[], dx = 28, dy = 28): boolean {
  if (items.length === 0) return false;
  const added: SceneItem[] = [];
  const idMap = new Map<string, string>();
  const ids = new Set(items.map((item) => item.value.id));
  const groupables = items
    .filter((item): item is SceneItem & { bucket: "shapes" | "strokes" } => item.bucket === "shapes" || item.bucket === "strokes")
    .map((item) => item.value);
  const groupMap = groupIdMap(ids, groupables);
  // #region agent log
  fetch("http://127.0.0.1:7492/ingest/a1c36740-69e3-4ac3-bc50-342eb97292c8",{method:"POST",headers:{"Content-Type":"application/json","X-Debug-Session-Id":"3bf319"},body:JSON.stringify({sessionId:"3bf319",runId:"pre-fix",hypothesisId:"B",location:"selection.ts:pasteItems",message:"pasteItems remap",data:{payloadCount:items.length,payloadGroupIds:items.map((item)=>"groupIds" in item.value ? item.value.groupIds ?? null : null),groupMapSize:groupMap.size,sceneStillHasPayload:items.some((item)=>scene.shapes.some((s)=>s.id===item.value.id)||scene.strokes.some((s)=>s.id===item.value.id))},timestamp:Date.now()})}).catch(()=>{});
  // #endregion
  for (const item of items) {
    if (item.bucket === "shapes") {
      const copy = cloneShape(item.value, dx, dy);
      remapGroupIds(copy, groupMap);
      idMap.set(item.value.id, copy.id);
      scene.shapes.push(copy);
      added.push({ bucket: "shapes", value: copy });
    } else if (item.bucket === "strokes") {
      const copy = cloneStroke(item.value, dx, dy);
      remapGroupIds(copy, groupMap);
      idMap.set(item.value.id, copy.id);
      scene.strokes.push(copy);
      added.push({ bucket: "strokes", value: copy });
    }
  }
  for (const item of items) {
    if (item.bucket !== "connectors") continue;
    const copy = remapConnector(item.value, idMap, dx, dy);
    if (!copy) continue;
    scene.connectors.push(copy);
    added.push({ bucket: "connectors", value: copy });
  }
  if (added.length === 0) return false;
  pushOp({ type: "addMany", items: added });
  scene.selectedIds = added.filter((item) => item.bucket !== "connectors").map((item) => item.value.id);
  if (scene.selectedIds.length === 0) scene.selectedIds = added.map((item) => item.value.id);
  clipboard = added.map((item) => clone(item));
  markSelectionChanged();
  markPaperDirty();
  return true;
}

export function pasteFromPayload(raw: string): boolean {
  try {
    const parsed = JSON.parse(raw) as { v?: number; items?: SceneItem[] };
    if (!Array.isArray(parsed.items) || parsed.items.length === 0) return false;
    return pasteItems(parsed.items);
  } catch {
    return false;
  }
}

export function pasteTextAsShape(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const { width, height } = { width: 800, height: 600 };
  const viewW = typeof window !== "undefined" ? window.innerWidth : width;
  const viewH = typeof window !== "undefined" ? window.innerHeight : height;
  const wx = (viewW / 2 - scene.camera.x) / scene.camera.scale;
  const wy = (viewH / 2 - scene.camera.y) / scene.camera.scale;
  const shape: Shape = {
    id: newStrokeId(),
    kind: "text",
    x: wx - 80,
    y: wy - 20,
    w: 240,
    h: 48,
    color: "#f0ece4",
    size: 5,
    text: trimmed,
    bbox: [wx - 80, wy - 20, wx + 160, wy + 28],
  };
  scene.shapes.push(shape);
  const item: SceneItem = { bucket: "shapes", value: shape };
  pushOp({ type: "add", item });
  scene.selectedIds = [shape.id];
  markSelectionChanged();
  markPaperDirty();
  return true;
}

export function cutSelection(): void {
  copySelection();
  deleteSelection();
}

export function pasteClipboard(): void {
  pasteItems(clipboard);
}

export function selectAll(): void {
  scene.selectedIds = [
    ...scene.shapes.map((s) => s.id),
    ...scene.strokes.map((s) => s.id),
    ...scene.connectors.map((s) => s.id),
  ];
  markSelectionChanged();
  markPaperDirty();
}

export function deleteSelection(): void {
  const ids = new Set(scene.selectedIds);
  if (ids.size === 0) return;
  const removed: { index: number; item: SceneItem }[] = [];

  for (let i = scene.connectors.length - 1; i >= 0; i--) {
    const connector = scene.connectors[i];
    if (!connector) continue;
    if (
      ids.has(connector.id) ||
      (connector.fromId !== undefined && ids.has(connector.fromId)) ||
      (connector.toId !== undefined && ids.has(connector.toId))
    ) {
      scene.connectors.splice(i, 1);
      removed.push({ index: i, item: { bucket: "connectors", value: connector } });
    }
  }
  for (let i = scene.shapes.length - 1; i >= 0; i--) {
    const shape = scene.shapes[i];
    if (!shape || !ids.has(shape.id)) continue;
    scene.shapes.splice(i, 1);
    removed.push({ index: i, item: { bucket: "shapes", value: shape } });
  }
  for (let i = scene.strokes.length - 1; i >= 0; i--) {
    const stroke = scene.strokes[i];
    if (!stroke || !ids.has(stroke.id)) continue;
    scene.strokes.splice(i, 1);
    removed.push({ index: i, item: { bucket: "strokes", value: stroke } });
  }

  if (removed.length === 0) return;
  scene.selectedIds = [];
  pushOp({ type: "erase", entries: removed });
  markSelectionChanged();
  markPaperDirty();
  pruneImageCache();
}

export function applyStyleToSelection(style: {
  color?: string;
  size?: number;
  fill?: Shape["fill"];
  fillColor?: string;
  fillHatch?: Shape["fillHatch"];
  stamp?: StampKind;
  dashed?: boolean;
  lineStyle?: Stroke["lineStyle"];
  route?: Connector["route"];
  startArrow?: Connector["startArrow"];
  endArrow?: Connector["endArrow"];
  textStyle?: TextStyle;
  opacity?: number;
  locked?: boolean;
  step?: number;
  highlighter?: boolean;
  flow?: Connector["flow"];
  pulse?: Shape["pulse"];
}): void {
  const before = snapshotSelection();
  if (before.length === 0 && !scene.editingId) return;
  for (const shape of selectedShapes()) {
    if (style.color) shape.color = style.color;
    if (style.size) {
      shape.size = style.size;
      refreshShapeBbox(shape);
    }
    if (style.fill !== undefined) shape.fill = style.fill;
    if (style.fillColor !== undefined) shape.fillColor = style.fillColor;
    if (style.fillHatch !== undefined) shape.fillHatch = style.fillHatch;
    if (style.opacity !== undefined) shape.opacity = style.opacity;
    if (style.locked !== undefined) {
      if (style.locked) shape.locked = true;
      else delete shape.locked;
    }
    if (style.step !== undefined) shape.step = style.step;
    if (style.pulse !== undefined) shape.pulse = { ...shape.pulse, ...style.pulse };
    if (style.stamp !== undefined && shape.kind === "stamp") {
      const prev = stampLabel(shape.stamp);
      shape.stamp = style.stamp;
      if (shape.stampStyle === "arch" && (!shape.text || shape.text === prev)) {
        shape.text = stampLabel(style.stamp);
      }
    }
    if (style.route !== undefined && shape.kind === "arrow") {
      const next = applyRouteStyle(
        { x: shape.x0, y: shape.y0 },
        { x: shape.x1, y: shape.y1 },
        style.route,
        shape.route,
        shape.bend,
      );
      shape.route = next.route;
      shape.bend = next.bend;
      refreshShapeBbox(shape);
    }
    if (style.textStyle) {
      shape.textStyle = { ...shape.textStyle, ...style.textStyle };
      if (style.textStyle.color && shape.kind === "text") shape.color = style.textStyle.color;
      fitTextShape(shape);
    }
  }
  for (const stroke of selectedStrokes()) {
    if (style.color) stroke.color = style.color;
    if (style.size) stroke.size = style.size;
    if (style.lineStyle !== undefined) stroke.lineStyle = style.lineStyle;
    if (style.opacity !== undefined) stroke.opacity = style.opacity;
    if (style.highlighter !== undefined) stroke.highlighter = style.highlighter;
    if (style.locked !== undefined) {
      if (style.locked) stroke.locked = true;
      else delete stroke.locked;
    }
    if (style.step !== undefined) stroke.step = style.step;
    if (style.size || style.lineStyle !== undefined) refreshStrokeBbox(stroke);
  }
  for (const connector of selectedConnectors()) {
    if (style.color) connector.color = style.color;
    if (style.size) connector.size = style.size;
    if (style.opacity !== undefined) connector.opacity = style.opacity;
    if (style.locked !== undefined) {
      if (style.locked) connector.locked = true;
      else delete connector.locked;
    }
    if (style.step !== undefined) connector.step = style.step;
    if (style.flow !== undefined) connector.flow = { ...connector.flow, ...style.flow };
    if (style.dashed !== undefined) connector.dashed = style.dashed;
    if (style.route !== undefined) {
      const ends = connectorEnds(connector);
      if (ends) {
        const next = applyRouteStyle(ends.start, ends.end, style.route, connector.route, connector.bend);
        connector.route = next.route;
        connector.bend = next.bend;
      } else {
        connector.route = style.route;
        if (style.route === "straight") connector.bend = undefined;
      }
    }
    if (style.startArrow !== undefined) connector.startArrow = style.startArrow;
    if (style.endArrow !== undefined) connector.endArrow = style.endArrow;
    if (style.textStyle) connector.textStyle = { ...connector.textStyle, ...style.textStyle };
  }
  if (style.textStyle && scene.editingId) {
    const editingShape = getShapeById(scene.editingId);
    if (editingShape && !selectedShapes().some((s) => s.id === editingShape.id)) {
      editingShape.textStyle = { ...editingShape.textStyle, ...style.textStyle };
      if (style.textStyle.color && editingShape.kind === "text") editingShape.color = style.textStyle.color;
      fitTextShape(editingShape);
    }
    const editingConn = getConnectorById(scene.editingId);
    if (editingConn && !selectedConnectors().some((c) => c.id === editingConn.id)) {
      editingConn.textStyle = { ...editingConn.textStyle, ...style.textStyle };
    }
  }
  const after = snapshotSelection();
  // #region agent log
  fetch("http://127.0.0.1:7492/ingest/a1c36740-69e3-4ac3-bc50-342eb97292c8",{method:"POST",headers:{"Content-Type":"application/json","X-Debug-Session-Id":"3bf319"},body:JSON.stringify({sessionId:"3bf319",runId:"pre-fix",hypothesisId:"D",location:"selection.ts:applyStyleToSelection",message:"applyStyle result",data:{style,changed:JSON.stringify(after)!==JSON.stringify(before),selected:scene.selectedIds,after:after.map((item)=>({id:item.value.id,opacity:"opacity" in item.value?item.value.opacity:null,step:"step" in item.value?item.value.step:null,locked:"locked" in item.value?item.value.locked:null,fill:"fill" in item.value?item.value.fill:null}))},timestamp:Date.now()})}).catch(()=>{});
  // #endregion
  if (JSON.stringify(after) === JSON.stringify(before)) {
    if (style.textStyle) {
      markPaperDirty();
      markSelectionChanged();
      relayoutTextEditor();
    }
    return;
  }
  pushOp({ type: "mutate", before, after });
  markPaperDirty();
  markSelectionChanged();
  relayoutTextEditor();
}

export function pruneSelection(): void {
  const ids = new Set([
    ...scene.shapes.map((s) => s.id),
    ...scene.strokes.map((s) => s.id),
    ...scene.connectors.map((s) => s.id),
  ]);
  const next = scene.selectedIds.filter((id) => ids.has(id));
  if (next.length !== scene.selectedIds.length) {
    scene.selectedIds = next;
    markSelectionChanged();
  }
}

export function restoreSnapshot(items: SceneItem[]): void {
  for (const item of items) {
    if (item.bucket === "shapes") {
      const i = scene.shapes.findIndex((s) => s.id === item.value.id);
      if (i >= 0) scene.shapes[i] = clone(item.value);
    } else if (item.bucket === "strokes") {
      const i = scene.strokes.findIndex((s) => s.id === item.value.id);
      if (i >= 0) scene.strokes[i] = clone(item.value);
    } else if (item.bucket === "connectors") {
      const i = scene.connectors.findIndex((s) => s.id === item.value.id);
      if (i >= 0) scene.connectors[i] = clone(item.value);
    }
  }
}
