import { worldPt, type Viewport, type WorldPt } from "./coords";

export const SCENE_VERSION = 1;

/**
 * One input sample as drawn, in world space. Never rewritten after capture.
 * `p` pressure 0–1, `t` ms since the stroke's `t0`, `alt` pen altitude in radians
 * (π/2 is upright). Width is derived from these at draw time.
 */
export type StrokePt = WorldPt & { readonly p: number; readonly t: number; readonly alt: number };

export const STROKE_STYLES = ["solid", "dash", "dot", "dashdot"] as const;
export type StrokeStyle = (typeof STROKE_STYLES)[number];

export interface Stroke {
  type: "stroke";
  id: string;
  pts: StrokePt[];
  color: string;
  /** Nominal width in world units: the chosen screen px divided by the zoom the stroke started at. */
  size: number;
  style: StrokeStyle;
  /** 0–1, applied to the whole stroke. */
  opacity: number;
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
        style: item.style,
        opacity: item.opacity,
        t0: item.t0,
        t1: item.t1,
      };
  }
}

/** Items are immutable once committed, so each is encoded once and reused by every later save. */
const itemJson = new WeakMap<Item, string>();

function encodeItem(item: Item): string {
  let json = itemJson.get(item);
  if (json === undefined) {
    json = JSON.stringify(writeItem(item));
    itemJson.set(item, json);
  }
  return json;
}

/**
 * Encodes items ahead of the next save while `hasTime()` holds, so a freshly loaded scene
 * never costs one long save. Returns true once every item is encoded.
 */
export function warmEncoding(items: readonly Item[], hasTime: () => boolean): boolean {
  for (const item of items) {
    if (itemJson.has(item)) continue;
    if (!hasTime()) return false;
    encodeItem(item);
  }
  return true;
}

/** Fixed key order, so the same scene always serialises to the same bytes. */
export function serializeScene(scene: Scene): string {
  const viewport = JSON.stringify({ x: scene.viewport.x, y: scene.viewport.y, zoom: scene.viewport.zoom });
  return `{"version":${JSON.stringify(scene.version)},"items":[${scene.items.map(encodeItem).join(",")}],"viewport":${viewport}}`;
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
  const style = o.style === undefined ? "solid" : o.style;
  if (!STROKE_STYLES.includes(style as StrokeStyle)) throw new Error(`Unknown stroke style ${String(style)}`);
  const opacity = o.opacity === undefined ? 1 : o.opacity;
  if (!isNum(opacity) || opacity <= 0 || opacity > 1) throw new Error("Malformed stroke opacity");
  return { type: "stroke", id: o.id, pts, color: o.color, size: o.size, style: style as StrokeStyle, opacity, t0: o.t0, t1: o.t1 };
}

export function deserializeScene(json: string): Scene {
  const raw = JSON.parse(json) as Record<string, unknown>;
  if (raw?.version !== SCENE_VERSION) throw new SceneVersionError(raw?.version);
  const v = raw.viewport as Record<string, unknown> | undefined;
  if (!v || !isNum(v.x) || !isNum(v.y) || !isNum(v.zoom)) throw new Error("Malformed viewport");
  if (!Array.isArray(raw.items)) throw new Error("Malformed items");
  return { version: SCENE_VERSION, items: raw.items.map(readItem), viewport: { x: v.x, y: v.y, zoom: v.zoom } };
}
