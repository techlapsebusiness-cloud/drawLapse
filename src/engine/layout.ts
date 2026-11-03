import { cameraForBox, easeCameraTo, fitToContent } from "./camera";
import { pushOp } from "./history";
import { markPaperDirty, scene } from "./scene";
import { selectionBounds } from "./selection";
import { shapeCenter } from "./shapes";
import type { Shape, Stroke } from "./types";

function viewSize(): { width: number; height: number } {
  if (typeof document === "undefined") return { width: 800, height: 600 };
  const el = document.querySelector<HTMLElement>("[data-ic-viewport]");
  if (el) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 8 && rect.height > 8) return { width: rect.width, height: rect.height };
  }
  return { width: window.innerWidth || 800, height: window.innerHeight || 600 };
}

export function isBoxShape(
  shape: Shape,
): shape is Shape & { x: number; y: number; w: number; h: number } {
  return (
    shape.kind === "rect" ||
    shape.kind === "cylinder" ||
    shape.kind === "text" ||
    shape.kind === "note" ||
    shape.kind === "frame" ||
    shape.kind === "stamp" ||
    shape.kind === "image"
  );
}

function centerOf(item: Shape | Stroke): { x: number; y: number } {
  if ("kind" in item) return shapeCenter(item);
  const [x0, y0, x1, y1] = item.bbox;
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
}

function frameContains(frame: Shape, x: number, y: number): boolean {
  if (frame.kind !== "frame") return false;
  return x >= frame.x && x <= frame.x + frame.w && y >= frame.y && y <= frame.y + frame.h;
}

export function adoptIntoFrames(): void {
  const frames = scene.shapes.filter((s) => s.kind === "frame");
  for (const shape of scene.shapes) {
    if (shape.kind === "frame") {
      delete shape.frameId;
      continue;
    }
    const c = shapeCenter(shape);
    let host: Shape | undefined;
    let area = Infinity;
    for (const frame of frames) {
      if (!isBoxShape(frame) || !frameContains(frame, c.x, c.y)) continue;
      const next = frame.w * frame.h;
      if (next < area) {
        area = next;
        host = frame;
      }
    }
    if (host) shape.frameId = host.id;
    else delete shape.frameId;
  }
  for (const stroke of scene.strokes) {
    const c = centerOf(stroke);
    let host: Shape | undefined;
    let area = Infinity;
    for (const frame of frames) {
      if (!isBoxShape(frame) || !frameContains(frame, c.x, c.y)) continue;
      const next = frame.w * frame.h;
      if (next < area) {
        area = next;
        host = frame;
      }
    }
    if (host) stroke.frameId = host.id;
    else delete stroke.frameId;
  }
}

function moveSelectedToEdge(bucket: "shapes" | "strokes" | "connectors", toStart: boolean): boolean {
  if (bucket === "shapes") {
    const keep: typeof scene.shapes = [];
    const moved: typeof scene.shapes = [];
    for (const item of scene.shapes) {
      if (scene.selectedIds.includes(item.id)) moved.push(item);
      else keep.push(item);
    }
    if (moved.length === 0) return false;
    scene.shapes = toStart ? [...moved, ...keep] : [...keep, ...moved];
    return true;
  }
  if (bucket === "strokes") {
    const keep: typeof scene.strokes = [];
    const moved: typeof scene.strokes = [];
    for (const item of scene.strokes) {
      if (scene.selectedIds.includes(item.id)) moved.push(item);
      else keep.push(item);
    }
    if (moved.length === 0) return false;
    scene.strokes = toStart ? [...moved, ...keep] : [...keep, ...moved];
    return true;
  }
  const keep: typeof scene.connectors = [];
  const moved: typeof scene.connectors = [];
  for (const item of scene.connectors) {
    if (scene.selectedIds.includes(item.id)) moved.push(item);
    else keep.push(item);
  }
  if (moved.length === 0) return false;
  scene.connectors = toStart ? [...moved, ...keep] : [...keep, ...moved];
  return true;
}

function idLists() {
  return {
    shapes: scene.shapes.map((s) => s.id),
    strokes: scene.strokes.map((s) => s.id),
    connectors: scene.connectors.map((s) => s.id),
  };
}

export function bringForward(): void {
  const before = idLists();
  const changed =
    moveSelectedToEdge("shapes", false) ||
    moveSelectedToEdge("strokes", false) ||
    moveSelectedToEdge("connectors", false);
  if (!changed) return;
  pushOp({ type: "zorder", before, after: idLists() });
  markPaperDirty();
}

export function sendBack(): void {
  const before = idLists();
  const changed =
    moveSelectedToEdge("shapes", true) ||
    moveSelectedToEdge("strokes", true) ||
    moveSelectedToEdge("connectors", true);
  if (!changed) return;
  pushOp({ type: "zorder", before, after: idLists() });
  markPaperDirty();
}

export function bringToFront(): void {
  bringForward();
}

export function sendToBack(): void {
  sendBack();
}

export type SearchHit = { id: string; bucket: "shapes" | "connectors"; x: number; y: number };

export function searchText(query: string): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits: SearchHit[] = [];
  for (const shape of scene.shapes) {
    if ((shape.text ?? "").toLowerCase().includes(q)) {
      const c = shapeCenter(shape);
      hits.push({ id: shape.id, bucket: "shapes", x: c.x, y: c.y });
    }
  }
  for (const connector of scene.connectors) {
    if ((connector.text ?? "").toLowerCase().includes(q)) {
      const from = connector.fromId ? scene.shapes.find((s) => s.id === connector.fromId) : undefined;
      const to = connector.toId ? scene.shapes.find((s) => s.id === connector.toId) : undefined;
      const a = from
        ? shapeCenter(from)
        : connector.start;
      const b = to ? shapeCenter(to) : connector.end;
      if (!a || !b) continue;
      hits.push({
        id: connector.id,
        bucket: "connectors",
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
      });
    }
  }
  return hits;
}

export function zoomToSelection(): void {
  const { width, height } = viewSize();
  const w = width > 8 ? width : 800;
  const h = height > 8 ? height : 600;
  const box = selectionBounds();
  if (!box) {
    fitToContent(w, h, 72);
    markPaperDirty();
    return;
  }
  easeCameraTo(cameraForBox([box.x, box.y, box.x + box.w, box.y + box.h], w, h, 72));
  markPaperDirty();
}

export function focusWorld(wx: number, wy: number): void {
  const { width, height } = viewSize();
  const w = width > 8 ? width : 800;
  const h = height > 8 ? height : 600;
  easeCameraTo(
    {
      x: w / 2 - wx * scene.camera.scale,
      y: h / 2 - wy * scene.camera.scale,
      scale: scene.camera.scale,
    },
    280,
  );
  markPaperDirty();
}
