import { worldPt, type Viewport, type WorldPt } from "./coords";

export const SCENE_VERSION = 1;

/**
 * One input sample as drawn, in world space. Never rewritten after capture.
 * `p` pressure 0–1, `t` ms since the stroke's `t0`, `alt` pen altitude in radians
 * (π/2 is upright). Width is derived from these at draw time.
 */
export type StrokePt = WorldPt & { readonly p: number; readonly t: number; readonly alt: number };

export interface Stroke {
  type: "stroke";
  id: string;
  pts: StrokePt[];
  color: string;
  size: number;
  t0: number;
  t1: number;
}

/** The union has one member today, by design. New item kinds join it without a migration. */
export type Item = Stroke;

export interface Scene {
  version: typeof SCENE_VERSION;
  items: Item[];
  viewport: Viewport;
}

export function emptyScene(): Scene {
  return { version: SCENE_VERSION, items: [], viewport: { x: 0, y: 0, zoom: 1 } };
}

export function strokePt(x: number, y: number, p: number, t: number, alt: number): StrokePt {
  return { ...worldPt(x, y), p, t, alt } as StrokePt;
}

function writeItem(item: Item): unknown {
  switch (item.type) {
    case "stroke":
      return {
        type: item.type,
        id: item.id,
        pts: item.pts.map((pt) => [pt.x, pt.y, pt.p, pt.t, pt.alt]),
        color: item.color,
        size: item.size,
        t0: item.t0,
        t1: item.t1,
      };
  }
}

/** Fixed key order, so the same scene always serialises to the same bytes. */
export function serializeScene(scene: Scene): string {
  return JSON.stringify({
    version: scene.version,
    items: scene.items.map(writeItem),
    viewport: { x: scene.viewport.x, y: scene.viewport.y, zoom: scene.viewport.zoom },
  });
}

export class SceneVersionError extends Error {
  readonly found: unknown;
  constructor(found: unknown) {
    super(`Unsupported scene version ${String(found)}; this build reads version ${SCENE_VERSION}.`);
    this.found = found;
  }
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function readItem(raw: unknown): Item {
  const o = raw as Record<string, unknown>;
  if (o?.type !== "stroke") throw new Error(`Unknown item type ${String(o?.type)}`);
  if (typeof o.id !== "string" || typeof o.color !== "string" || !isNum(o.size) || !isNum(o.t0) || !isNum(o.t1)) {
    throw new Error("Malformed stroke");
  }
  if (!Array.isArray(o.pts)) throw new Error("Malformed stroke points");
  const pts = o.pts.map((pt) => {
    if (!Array.isArray(pt) || pt.length !== 5 || !pt.every(isNum)) throw new Error("Malformed stroke point");
    const [x, y, p, t, alt] = pt as number[];
    return strokePt(x!, y!, p!, t!, alt!);
  });
  return { type: "stroke", id: o.id, pts, color: o.color, size: o.size, t0: o.t0, t1: o.t1 };
}

export function deserializeScene(json: string): Scene {
  const raw = JSON.parse(json) as Record<string, unknown>;
  if (raw?.version !== SCENE_VERSION) throw new SceneVersionError(raw?.version);
  const v = raw.viewport as Record<string, unknown> | undefined;
  if (!v || !isNum(v.x) || !isNum(v.y) || !isNum(v.zoom)) throw new Error("Malformed viewport");
  if (!Array.isArray(raw.items)) throw new Error("Malformed items");
  return { version: SCENE_VERSION, items: raw.items.map(readItem), viewport: { x: v.x, y: v.y, zoom: v.zoom } };
}
