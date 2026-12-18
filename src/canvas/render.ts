import { chipPalette, drawChip, type ChipPalette } from "./chip";
import type { Viewport } from "./coords";
import { solidOutline, strokeMarks, type Pt } from "./ink";
import { NODE_H, NODE_W, strokePt, type Item, type Node, type Scene, type Stroke, type StrokePt, type StrokeStyle } from "./scene";

export type Box = { minX: number; minY: number; maxX: number; maxY: number };

/** Marks whose widths round to the same bucket: dots filled as one path, dashes stroked as one. */
type Batch = { w: number; dots: Path2D | null; dashes: Path2D | null };
/** What a stroke paints: a filled outline (solid) or batches of stamped marks (patterned). */
type Geom = { fill: Path2D | null; batches: Batch[]; box: Box };

/** Mark widths are bucketed to this share of the nominal width, so a stroke is a handful of draw calls. */
const WIDTH_BUCKET = 0.04;

const cache = new WeakMap<Stroke, Geom>();

function emptyBox(): Box {
  return { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
}

function grow(box: Box, x: number, y: number, r: number): void {
  if (x - r < box.minX) box.minX = x - r;
  if (y - r < box.minY) box.minY = y - r;
  if (x + r > box.maxX) box.maxX = x + r;
  if (y + r > box.maxY) box.maxY = y + r;
}

function build(pts: readonly StrokePt[], size: number, style: StrokeStyle, taperEnd = true, taper = true): Geom {
  const box = emptyBox();
  if (style === "solid") {
    const poly = solidOutline(pts, size, taperEnd, taper);
    const fill = new Path2D();
    if (poly.length > 0) {
      fill.moveTo(poly[0]!.x, poly[0]!.y);
      for (const p of poly) {
        fill.lineTo(p.x, p.y);
        grow(box, p.x, p.y, 0);
      }
      fill.closePath();
    }
    return { fill, batches: [], box };
  }
  const q = size * WIDTH_BUCKET;
  const buckets = new Map<number, Batch>();
  const batch = (w: number): Batch => {
    const k = Math.max(1, Math.round(w / q));
    let b = buckets.get(k);
    if (!b) buckets.set(k, (b = { w: k * q, dots: null, dashes: null }));
    return b;
  };
  for (const m of strokeMarks(pts, size, style, taperEnd, taper)) {
    const b = batch(m.w);
    if (m.kind === "dot") {
      const r = b.w / 2;
      b.dots ??= new Path2D();
      b.dots.moveTo(m.x + r, m.y);
      b.dots.arc(m.x, m.y, r, 0, Math.PI * 2);
      grow(box, m.x, m.y, r);
    } else {
      b.dashes ??= new Path2D();
      const first: Pt = m.pts[0]!;
      b.dashes.moveTo(first.x, first.y);
      for (const p of m.pts) {
        b.dashes.lineTo(p.x, p.y);
        grow(box, p.x, p.y, b.w / 2);
      }
    }
  }
  return { fill: null, batches: [...buckets.values()], box };
}

/**
 * World-space geometry, built once per stroke; pan, zoom and every repaint reuse it. A stroke's
 * points, size and style never change after commit, so the stroke object is the cache key.
 */
function geometry(stroke: Stroke): Geom {
  let hit = cache.get(stroke);
  if (!hit) {
    hit = build(stroke.pts, stroke.size, stroke.style);
    cache.set(stroke, hit);
  }
  return hit;
}

export function strokeBox(stroke: Stroke): Box {
  return geometry(stroke).box;
}

/** The single world → device mapping. Everything after it draws in world units. */
export function applyView(ctx: CanvasRenderingContext2D, v: Viewport, dpr: number): void {
  const k = dpr * v.zoom;
  ctx.setTransform(k, 0, 0, k, -v.x * k, -v.y * k);
}

export function clearCanvas(ctx: CanvasRenderingContext2D): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

/** Node ids in this list. Edges look their ends up here instead of storing a path. */
export function nodesById(items: readonly Item[]): Map<string, Node> {
  const nodes = new Map<string, Node>();
  for (const item of items) if (item.type === "node") nodes.set(item.id, item);
  return nodes;
}

export function drawItem(
  ctx: CanvasRenderingContext2D,
  item: Item,
  nodes?: ReadonlyMap<string, Node>,
  palette?: ChipPalette,
): void {
  switch (item.type) {
    case "stroke":
      paint(ctx, geometry(item), item.color, item.opacity);
      return;
    case "node":
      drawChip(ctx, item, palette ?? chipPalette());
      return;
    case "edge":
      if (nodes) drawEdge(ctx, item, nodes);
  }
}

/** A straight world-space line between node centres. Routing arrives with connectors. */
function drawEdge(ctx: CanvasRenderingContext2D, edge: { from: string; to: string }, nodes: ReadonlyMap<string, Node>): void {
  const a = nodes.get(edge.from);
  const b = nodes.get(edge.to);
  if (!a || !b) return;
  ctx.save();
  ctx.strokeStyle = "#8a8478";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(a.x + NODE_W / 2, a.y + NODE_H / 2);
  ctx.lineTo(b.x + NODE_W / 2, b.y + NODE_H / 2);
  ctx.stroke();
  ctx.restore();
}

function itemBox(item: Item, nodes: ReadonlyMap<string, Node>): Box | null {
  if (item.type === "stroke") return geometry(item).box;
  if (item.type === "node") return { minX: item.x, minY: item.y, maxX: item.x + NODE_W, maxY: item.y + NODE_H };
  const a = nodes.get(item.from);
  const b = nodes.get(item.to);
  if (!a || !b) return null;
  const ax = a.x + NODE_W / 2;
  const ay = a.y + NODE_H / 2;
  const bx = b.x + NODE_W / 2;
  const by = b.y + NODE_H / 2;
  return { minX: Math.min(ax, bx), minY: Math.min(ay, by), maxX: Math.max(ax, bx), maxY: Math.max(ay, by) };
}

let inkSwap: ReadonlyMap<string, string> = new Map();

/** Swaps the theme ink for one paint and returns the previous map. */
export function replaceInkSwap(swap: ReadonlyMap<string, string>): ReadonlyMap<string, string> {
  const prev = inkSwap;
  inkSwap = swap;
  return prev;
}

/**
 * Each theme's default ink is drawn as the other theme's while that theme is showing, so a
 * page drawn in Night stays legible on Paper. Only display changes; saved colours do not.
 */
export function setInkSwap(swap: ReadonlyMap<string, string>): void {
  inkSwap = swap;
}

/** Within a mark the width never changes; round caps on the dashes come from the canvas. */
function paint(ctx: CanvasRenderingContext2D, g: Geom, color: string, opacity: number): void {
  const ink = inkSwap.get(color) ?? color;
  ctx.fillStyle = ink;
  ctx.globalAlpha = opacity;
  if (g.fill) ctx.fill(g.fill);
  if (g.batches.length > 0) {
    ctx.strokeStyle = ink;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const b of g.batches) {
      if (b.dots) ctx.fill(b.dots);
      if (b.dashes) {
        ctx.lineWidth = b.w;
        ctx.stroke(b.dashes);
      }
    }
  }
  ctx.globalAlpha = 1;
}

/** What the pencil will draw with. `px` is screen px; strokes store it divided by zoom. */
export type Pen = { color: string; px: number; style: StrokeStyle; opacity: number };

const overlaps = (a: Box, b: Box): boolean => !(a.maxX < b.minX || a.minX > b.maxX || a.maxY < b.minY || a.minY > b.maxY);

const SELECT = "#6965db";
const EMPTY_IDS: ReadonlySet<string> = new Set();

function drawSelectRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, zoom: number): void {
  const pad = 4 / zoom;
  ctx.strokeRect(x - pad, y - pad, w + pad * 2, h + pad * 2);
}

function drawItems(
  ctx: CanvasRenderingContext2D,
  items: readonly Item[],
  zoom: number,
  view: Box,
  selected: Stroke | null,
  selectedNodes: ReadonlySet<string>,
): void {
  const nodes = nodesById(items);
  const palette = chipPalette();
  for (const item of items) {
    const box = itemBox(item, nodes);
    if (box && overlaps(box, view)) drawItem(ctx, item, nodes, palette);
  }
  ctx.save();
  ctx.strokeStyle = SELECT;
  ctx.lineWidth = 1.5 / zoom;
  ctx.setLineDash([4 / zoom, 3 / zoom]);
  for (const item of items) {
    if (item.type !== "node" || !selectedNodes.has(item.id)) continue;
    const box = itemBox(item, nodes);
    if (box && overlaps(box, view)) drawSelectRect(ctx, item.x, item.y, NODE_W, NODE_H, zoom);
  }
  if (selected) {
    const b = geometry(selected).box;
    drawSelectRect(ctx, b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY, zoom);
  }
  ctx.restore();
}

const GUIDE = "#ff2bd6";

/** Magenta lines through matched edges. `at` is a world coordinate; the view supplies the span. */
export function drawGuides(
  ctx: CanvasRenderingContext2D,
  guides: readonly { axis: "x" | "y"; at: number }[],
  v: Viewport,
  cssW: number,
  cssH: number,
): void {
  const x0 = v.x;
  const y0 = v.y;
  const x1 = v.x + cssW / v.zoom;
  const y1 = v.y + cssH / v.zoom;
  ctx.save();
  ctx.strokeStyle = GUIDE;
  ctx.lineWidth = 1 / v.zoom;
  ctx.beginPath();
  for (const guide of guides) {
    if (guide.axis === "x") {
      ctx.moveTo(guide.at, y0);
      ctx.lineTo(guide.at, y1);
    } else {
      ctx.moveTo(x0, guide.at);
      ctx.lineTo(x1, guide.at);
    }
  }
  ctx.stroke();
  ctx.restore();
}

/** The drag rectangle while a marquee is in progress. World units, drawn on the wet layer. */
export function drawMarquee(ctx: CanvasRenderingContext2D, box: Box, zoom: number): void {
  ctx.save();
  ctx.strokeStyle = SELECT;
  ctx.lineWidth = 1 / zoom;
  ctx.setLineDash([4 / zoom, 3 / zoom]);
  ctx.strokeRect(box.minX, box.minY, box.maxX - box.minX, box.maxY - box.minY);
  ctx.restore();
}

/** Full redraw of committed items. `view` is the visible world rect, for culling. */
export function paintPaper(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  dpr: number,
  view: Box,
  selected: Stroke | null,
  selectedNodes: ReadonlySet<string> = EMPTY_IDS,
): void {
  clearCanvas(ctx);
  applyView(ctx, scene.viewport, dpr);
  drawItems(ctx, scene.items, scene.viewport.zoom, view, selected, selectedNodes);
}

/** Redraws only the world rect `region`, leaving every pixel outside it untouched. */
export function paintRegion(
  ctx: CanvasRenderingContext2D,
  items: readonly Item[],
  v: Viewport,
  dpr: number,
  region: Box,
  selected: Stroke | null,
  selectedNodes: ReadonlySet<string> = EMPTY_IDS,
): void {
  const w = region.maxX - region.minX;
  const h = region.maxY - region.minY;
  if (w <= 0 || h <= 0) return;
  ctx.save();
  applyView(ctx, v, dpr);
  ctx.beginPath();
  ctx.rect(region.minX, region.minY, w, h);
  ctx.clip();
  ctx.clearRect(region.minX, region.minY, w, h);
  drawItems(ctx, items, v.zoom, region, selected, selectedNodes);
  ctx.restore();
}

/** The in-progress stroke plus its predicted tip. Nothing here is committed. */
export function paintWet(
  ctx: CanvasRenderingContext2D,
  v: Viewport,
  dpr: number,
  pts: readonly StrokePt[],
  predicted: readonly StrokePt[],
  stroke: { color: string; size: number; style: StrokeStyle; opacity: number },
): void {
  clearCanvas(ctx);
  if (pts.length === 0) return;
  applyView(ctx, v, dpr);
  const all = predicted.length ? [...pts, ...predicted] : pts;
  paint(ctx, build(all, stroke.size, stroke.style, false), stroke.color, stroke.opacity);
}

/**
 * Draws a sample stroke through the real engine into a small canvas, for the rail cells and
 * pickers. `width` is in CSS px; the sample runs left to right with a gentle wave.
 */
export function paintPreview(
  canvas: HTMLCanvasElement,
  stroke: { color: string; width: number; style: StrokeStyle; opacity: number },
  shape: "wave" | "flat" = "wave",
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  clearCanvas(ctx);
  const pad = Math.min(w / 2 - 1, stroke.width / 2 + 3);
  const amp = shape === "wave" ? Math.max(0, h / 2 - stroke.width / 2 - 3) * 0.6 : 0;
  const pts: StrokePt[] = [];
  const n = Math.max(8, Math.round((w - pad * 2) / 1.5));
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    pts.push(strokePt(pad + u * (w - pad * 2), h / 2 - Math.sin(u * Math.PI * 2) * amp, 1, i * 16, Math.PI / 2));
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  paint(ctx, build(pts, stroke.width, stroke.style, true, false), stroke.color, stroke.opacity);
}
