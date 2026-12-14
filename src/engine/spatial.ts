import { connectorBbox } from "./connectors";
import { scene, setPaperDirtyHook } from "./scene";
import { GRID_SPACING } from "./types";
import type { Connector, Shape, Stroke } from "./types";

type BBox = readonly [number, number, number, number];

const CELL = GRID_SPACING;
const cells = new Map<string, Set<string>>();
const boxes = new Map<string, BBox>();
let generation = 0;
let stale = true;

setPaperDirtyHook(() => {
  stale = true;
});

function key(cx: number, cy: number): string {
  return `${cx},${cy}`;
}

function cellRange(bbox: BBox): { x0: number; y0: number; x1: number; y1: number } {
  return {
    x0: Math.floor(bbox[0] / CELL),
    y0: Math.floor(bbox[1] / CELL),
    x1: Math.floor(bbox[2] / CELL),
    y1: Math.floor(bbox[3] / CELL),
  };
}

function insert(id: string, bbox: BBox): void {
  boxes.set(id, bbox);
  const range = cellRange(bbox);
  for (let y = range.y0; y <= range.y1; y++) {
    for (let x = range.x0; x <= range.x1; x++) {
      const k = key(x, y);
      let set = cells.get(k);
      if (!set) {
        set = new Set();
        cells.set(k, set);
      }
      set.add(id);
    }
  }
}

/** Add one committed item without rebuilding the index. A stale index rebuilds on the next query. */
export function spatialInsertBox(id: string, bbox: BBox): void {
  if (stale) return;
  insert(id, bbox);
}

export function spatialClear(): void {
  cells.clear();
  boxes.clear();
  generation += 1;
}

export function spatialRebuild(): void {
  spatialClear();
  for (const shape of scene.shapes) insert(shape.id, shape.bbox);
  for (const stroke of scene.strokes) insert(stroke.id, stroke.bbox);
  for (const connector of scene.connectors) {
    const box = connectorBbox(connector);
    if (box) insert(connector.id, box);
  }
  stale = false;
}

export function spatialQuery(bbox: BBox): Set<string> {
  if (stale) spatialRebuild();
  const ids = new Set<string>();
  const range = cellRange(bbox);
  for (let y = range.y0; y <= range.y1; y++) {
    for (let x = range.x0; x <= range.x1; x++) {
      const set = cells.get(key(x, y));
      if (!set) continue;
      for (const id of set) {
        const box = boxes.get(id);
        if (!box) continue;
        if (box[2] >= bbox[0] && box[0] <= bbox[2] && box[3] >= bbox[1] && box[1] <= bbox[3]) {
          ids.add(id);
        }
      }
    }
  }
  return ids;
}

export function spatialGeneration(): number {
  return generation;
}

export function spatialHas(id: string): boolean {
  return boxes.has(id);
}

/** Candidate ids near a point, padded in world units. */
export function spatialAt(x: number, y: number, pad = 24): Set<string> {
  return spatialQuery([x - pad, y - pad, x + pad, y + pad]);
}

export type IndexedItem =
  | { bucket: "shapes"; value: Shape }
  | { bucket: "strokes"; value: Stroke }
  | { bucket: "connectors"; value: Connector };

export function itemsInView(view: BBox): IndexedItem[] {
  const ids = spatialQuery(view);
  const out: IndexedItem[] = [];
  for (const shape of scene.shapes) {
    if (ids.has(shape.id)) out.push({ bucket: "shapes", value: shape });
  }
  for (const stroke of scene.strokes) {
    if (ids.has(stroke.id)) out.push({ bucket: "strokes", value: stroke });
  }
  for (const connector of scene.connectors) {
    if (ids.has(connector.id)) out.push({ bucket: "connectors", value: connector });
  }
  return out;
}
