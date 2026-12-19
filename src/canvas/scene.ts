import { worldPt, type Viewport, type WorldPt } from "./coords";
import type { Side } from "./route";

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

/** Fixed chip size, in world units. Importance is position, not size. */
export const NODE_W = 192;
export const NODE_H = 30;

export const KINDS = ["basic", "client", "edge", "compute", "data", "cache", "msg"] as const;
export type Kind = (typeof KINDS)[number];

export const EDGE_STYLES = ["sync", "async", "data"] as const;
export type EdgeStyle = (typeof EDGE_STYLES)[number];

/** A diagram chip. `x` and `y` are the top-left in world space. */
export interface Node {
  type: "node";
  id: string;
  x: number;
  y: number;
  kind: Kind;
  /** Key into the icon registry. Null draws no icon. */
  icon: string | null;
  title: string;
  /** Runtime facts only. An empty string draws no detail line. */
  detail: string;
}

/**
 * A connector. `from` and `to` are node ids, never coordinates, so a move cannot leave a stale path.
 */
export interface Edge {
  type: "edge";
  id: string;
  from: string;
  to: string;
  /** Null re-picks the side from the nodes' positions. A set side stays pinned. */
  fromSide: Side | null;
  toSide: Side | null;
  style: EdgeStyle;
  label: string;
}

/** New item kinds join the union without a version bump. A file from before they existed simply has none. */
export type Item = Stroke | Node | Edge;

export interface Scene {
  version: typeof SCENE_VERSION;
  name: string;
  createdAt: number;
  updatedAt: number;
  items: Item[];
  viewport: Viewport;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** `Canvas 18 Dec`. The date is local, which is the date the person sees. */
export function defaultCanvasName(at: number): string {
  const d = new Date(at);
  return `Canvas ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export const NAME_MAX = 80;

/** Trimmed, capped at 80 characters. An empty result is the date name for `createdAt`. */
export function commitName(raw: string, createdAt: number): string {
  const trimmed = raw.trim().slice(0, NAME_MAX);
  return trimmed.length > 0 ? trimmed : defaultCanvasName(createdAt);
}

/** `order-platform-18-dec` — the name, slugified, with the created date when it is not already there. */
export function exportBasename(name: string, createdAt: number): string {
  const d = new Date(createdAt);
  const date = `${d.getDate()}-${MONTHS[d.getMonth()]!.toLowerCase()}`;
  const slug = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const base = slug.length > 0 ? slug : "canvas";
  return base.endsWith(`-${date}`) ? base : `${base}-${date}`;
}

export function emptyScene(now = Date.now()): Scene {
  return {
    version: SCENE_VERSION,
    name: defaultCanvasName(now),
    createdAt: now,
    updatedAt: now,
    items: [],
    viewport: { x: 0, y: 0, zoom: 1 },
  };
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
    case "node":
      return {
        type: item.type,
        id: item.id,
        x: item.x,
        y: item.y,
        kind: item.kind,
        icon: item.icon,
        title: item.title,
        detail: item.detail,
      };
    case "edge":
      return {
        type: item.type,
        id: item.id,
        from: item.from,
        to: item.to,
        fromSide: item.fromSide,
        toSide: item.toSide,
        style: item.style,
        label: item.label,
      };
  }
}

/**
 * Strokes are immutable once committed, so each is encoded once and reused.
 * A node is mutated in place by a move or a text edit, and that drops its cached bytes.
 */
const itemJson = new WeakMap<Item, string>();

function encodeItem(item: Item): string {
  let json = itemJson.get(item);
  if (json === undefined) {
    json = JSON.stringify(writeItem(item));
    itemJson.set(item, json);
  }
  return json;
}

/** Call after a node is moved or its text changes, so the next save writes the new values. */
export function forgetEncoding(item: Item): void {
  itemJson.delete(item);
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
  const head = `{"version":${JSON.stringify(scene.version)},"name":${JSON.stringify(scene.name)},"createdAt":${JSON.stringify(scene.createdAt)},"updatedAt":${JSON.stringify(scene.updatedAt)}`;
  return `${head},"items":[${scene.items.map(encodeItem).join(",")}],"viewport":${viewport}}`;
}

export class SceneVersionError extends Error {
  readonly found: unknown;
  constructor(found: unknown) {
    super(`Unsupported scene version ${String(found)}; this build reads version ${SCENE_VERSION}.`);
    this.found = found;
  }
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function readString(v: unknown, label: string): string {
  if (typeof v !== "string") throw new Error(`Malformed ${label}`);
  return v;
}

function readNode(o: Record<string, unknown>): Node {
  if (!isNum(o.x) || !isNum(o.y)) throw new Error("Malformed node");
  if (!KINDS.includes(o.kind as Kind)) throw new Error(`Unknown node kind ${String(o.kind)}`);
  if (o.icon !== null && typeof o.icon !== "string") throw new Error("Malformed node icon");
  return {
    type: "node",
    id: readString(o.id, "node id"),
    x: o.x,
    y: o.y,
    kind: o.kind as Kind,
    icon: o.icon,
    title: readString(o.title, "node title"),
    detail: readString(o.detail, "node detail"),
  };
}

const SIDES = ["left", "right", "top", "bottom"] as const;

function readSide(v: unknown, label: string): Side | null {
  if (v === undefined || v === null) return null;
  if (SIDES.includes(v as Side)) return v as Side;
  throw new Error(`Unknown ${label} ${String(v)}`);
}

function readEdge(o: Record<string, unknown>): Edge {
  if (!EDGE_STYLES.includes(o.style as EdgeStyle)) throw new Error(`Unknown edge style ${String(o.style)}`);
  return {
    type: "edge",
    id: readString(o.id, "edge id"),
    from: readString(o.from, "edge from"),
    to: readString(o.to, "edge to"),
    fromSide: readSide(o.fromSide, "edge fromSide"),
    toSide: readSide(o.toSide, "edge toSide"),
    style: o.style as EdgeStyle,
    label: readString(o.label, "edge label"),
  };
}

function readItem(raw: unknown): Item {
  const o = raw as Record<string, unknown>;
  if (o?.type === "node") return readNode(o);
  if (o?.type === "edge") return readEdge(o);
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
  const createdAt = isNum(raw.createdAt) ? raw.createdAt : Date.now();
  const updatedAt = isNum(raw.updatedAt) ? raw.updatedAt : createdAt;
  const name = typeof raw.name === "string" ? commitName(raw.name, createdAt) : defaultCanvasName(createdAt);
  return {
    version: SCENE_VERSION,
    name,
    createdAt,
    updatedAt,
    items: raw.items.map(readItem),
    viewport: { x: v.x, y: v.y, zoom: v.zoom },
  };
}
