import { pushOp } from "./history";
import { connectorBbox } from "./connectors";
import { translateConnector } from "./connectors";
import { markPaperDirty, markSelectionChanged, scene } from "./scene";
import { selectedConnectors, selectedShapes, selectedStrokes, selectionBounds } from "./selection";
import { translateShape, translateStroke } from "./shapes";
import type { Connector, Shape, Stroke } from "./types";

export type AlignAxis = "x" | "y";
export type AlignMode = "start" | "center" | "end";

type Entry = {
  id: string;
  bucket: "shapes" | "strokes" | "connectors";
  box: { x: number; y: number; w: number; h: number };
};

function boxOf(item: Shape | Stroke | Connector): { x: number; y: number; w: number; h: number } | null {
  if ("kind" in item || "points" in item) {
    const [x0, y0, x1, y1] = item.bbox;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  const bbox = connectorBbox(item);
  if (!bbox) return null;
  return { x: bbox[0], y: bbox[1], w: bbox[2] - bbox[0], h: bbox[3] - bbox[1] };
}

function entries(): Entry[] {
  const out: Entry[] = [];
  for (const shape of selectedShapes()) {
    const box = boxOf(shape);
    if (box) out.push({ id: shape.id, bucket: "shapes", box });
  }
  for (const stroke of selectedStrokes()) {
    const box = boxOf(stroke);
    if (box) out.push({ id: stroke.id, bucket: "strokes", box });
  }
  for (const connector of selectedConnectors()) {
    const box = boxOf(connector);
    if (box) out.push({ id: connector.id, bucket: "connectors", box });
  }
  return out;
}

function shift(id: string, bucket: Entry["bucket"], dx: number, dy: number): void {
  if (bucket === "shapes") {
    const shape = scene.shapes.find((s) => s.id === id);
    if (shape) translateShape(shape, dx, dy);
    return;
  }
  if (bucket === "strokes") {
    const stroke = scene.strokes.find((s) => s.id === id);
    if (stroke) translateStroke(stroke, dx, dy);
    return;
  }
  const connector = scene.connectors.find((c) => c.id === id);
  if (connector) translateConnector(connector, dx, dy);
}

function commit(parts: { id: string; bucket: Entry["bucket"]; dx: number; dy: number }[]): void {
  if (parts.length === 0) return;
  pushOp({ type: "move", parts });
  markSelectionChanged();
  markPaperDirty();
}

export function alignSelection(axis: AlignAxis, mode: AlignMode): boolean {
  const items = entries();
  if (items.length < 2) return false;
  const hull = selectionBounds();
  if (!hull) return false;
  const parts: { id: string; bucket: Entry["bucket"]; dx: number; dy: number }[] = [];
  for (const item of items) {
    let dx = 0;
    let dy = 0;
    if (axis === "x") {
      const target =
        mode === "start" ? hull.x : mode === "end" ? hull.x + hull.w - item.box.w : hull.x + (hull.w - item.box.w) / 2;
      dx = target - item.box.x;
    } else {
      const target =
        mode === "start" ? hull.y : mode === "end" ? hull.y + hull.h - item.box.h : hull.y + (hull.h - item.box.h) / 2;
      dy = target - item.box.y;
    }
    if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) continue;
    shift(item.id, item.bucket, dx, dy);
    parts.push({ id: item.id, bucket: item.bucket, dx, dy });
  }
  commit(parts);
  return parts.length > 0;
}

export function distributeSelection(axis: AlignAxis): boolean {
  const items = entries();
  if (items.length < 3) return false;
  const sorted = [...items].sort((a, b) => (axis === "x" ? a.box.x - b.box.x : a.box.y - b.box.y));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (!first || !last) return false;
  const span =
    axis === "x"
      ? last.box.x + last.box.w - first.box.x
      : last.box.y + last.box.h - first.box.y;
  const sizes = sorted.reduce((sum, item) => sum + (axis === "x" ? item.box.w : item.box.h), 0);
  const gap = (span - sizes) / (sorted.length - 1);
  let cursor = axis === "x" ? first.box.x : first.box.y;
  const parts: { id: string; bucket: Entry["bucket"]; dx: number; dy: number }[] = [];
  for (const item of sorted) {
    const size = axis === "x" ? item.box.w : item.box.h;
    const pos = axis === "x" ? item.box.x : item.box.y;
    const delta = cursor - pos;
    if (Math.abs(delta) >= 0.01) {
      const dx = axis === "x" ? delta : 0;
      const dy = axis === "y" ? delta : 0;
      shift(item.id, item.bucket, dx, dy);
      parts.push({ id: item.id, bucket: item.bucket, dx, dy });
    }
    cursor += size + gap;
  }
  commit(parts);
  return parts.length > 0;
}
