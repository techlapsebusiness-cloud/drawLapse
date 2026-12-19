import { chipPalette, drawChip, type ChipPalette } from "./chip";
import type { Viewport } from "./coords";
import { solidOutline, strokeMarks, type Pt } from "./ink";
import { ARROW_HALF, ARROW_LEN, FLOW_UNDERLAY, PATH_DIM, tangentAt } from "./motion";
import { ELBOW, PORT_DOT, SIDES, pathMidpoint, portPoint, routeNodes, type Pt as RoutePt } from "./route";
import { NODE_H, NODE_W, strokePt, type Edge, type Item, type Node, type Scene, type Stroke, type StrokePt, type StrokeStyle } from "./scene";

export type PaperMotion = {
  hide: ReadonlySet<string>;
  keep: ReadonlySet<string> | null;
  underlay: ReadonlySet<string>;
};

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

/** Sync and async wires are 1.5; data is 2.1. */
export function edgeWidth(style: Edge["style"]): number {
  return style === "data" ? 2.1 : 1.5;
}

function union(box: Box, x: number, y: number, r = 0): void {
  grow(box, x, y, r);
}

/**
 * World-space bounds of one item. Edges include half the wire width and the label chip.
 * Null when an edge is missing an end.
 */
export function itemBounds(item: Item, nodes: ReadonlyMap<string, Node>): Box | null {
  switch (item.type) {
    case "stroke": {
      const box = geometry(item).box;
      return Number.isFinite(box.minX) ? box : null;
    }
    case "node":
      return { minX: item.x, minY: item.y, maxX: item.x + NODE_W, maxY: item.y + NODE_H };
    case "edge": {
      const a = nodes.get(item.from);
      const b = nodes.get(item.to);
      if (!a || !b) return null;
      const points = routeNodes(a, b, item.fromSide, item.toSide);
      const box = emptyBox();
      const half = edgeWidth(item.style) / 2;
      for (const point of points) union(box, point.x, point.y, half);
      const tip = points[points.length - 1];
      if (tip) union(box, tip.x, tip.y, ARROW_LEN);
      const label = item.label.trim();
      const mid = pathMidpoint(points);
      if (label && mid) {
        const width = label.length * 5.4 + 8;
        union(box, mid.x - width / 2, mid.y - 7);
        union(box, mid.x + width / 2, mid.y + 7);
      }
      return Number.isFinite(box.minX) ? box : null;
    }
    default: {
      const _never: never = item;
      throw new Error(`itemBounds: unhandled ${(_never as Item).type}`);
    }
  }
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
      if (nodes) drawEdge(ctx, item, nodes, palette ?? chipPalette());
      return;
    default: {
      const _never: never = item;
      throw new Error(`drawItem: unhandled ${(_never as Item).type}`);
    }
  }
}

export function edgeColor(edge: Edge, palette: ChipPalette): string {
  if (edge.style === "data") return palette.kind.data;
  if (edge.style === "async") return palette.wire2;
  return palette.wire;
}

/** Orthogonal corners. The elbow radius is clamped by the canvas when a segment is shorter than it. */
export function traceRoute(ctx: CanvasRenderingContext2D, points: readonly RoutePt[]): void {
  const first = points[0];
  if (!first) return;
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  if (points.length === 2) {
    ctx.lineTo(points[1]!.x, points[1]!.y);
    return;
  }
  for (let i = 1; i < points.length - 1; i++) {
    const corner = points[i]!;
    const next = points[i + 1]!;
    ctx.arcTo(corner.x, corner.y, next.x, next.y, ELBOW);
  }
  const last = points[points.length - 1]!;
  ctx.lineTo(last.x, last.y);
}

function drawWireLabel(ctx: CanvasRenderingContext2D, label: string, at: RoutePt, palette: ChipPalette): void {
  ctx.font = '500 9px "IBM Plex Sans", ui-sans-serif, sans-serif';
  const width = ctx.measureText(label).width;
  const padX = 4;
  const height = 14;
  ctx.fillStyle = palette.paper;
  ctx.fillRect(at.x - width / 2 - padX, at.y - height / 2, width + padX * 2, height);
  ctx.fillStyle = palette.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, at.x, at.y);
}

/** Four dots on the sides that can start a wire. Diameter stays constant on screen. */
export function drawPorts(ctx: CanvasRenderingContext2D, node: Node, zoom: number, coarse: boolean, palette: ChipPalette): void {
  const radius = (coarse ? PORT_DOT.coarse : PORT_DOT.fine) / 2 / zoom;
  ctx.save();
  ctx.fillStyle = palette.ink;
  for (const side of SIDES) {
    const at = portPoint(node, side);
    ctx.beginPath();
    ctx.arc(at.x, at.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** The in-progress wire while a port is dragged. Dashed over empty canvas; solid once a target is hovered. */
export function drawRoute(
  ctx: CanvasRenderingContext2D,
  points: readonly RoutePt[],
  color: string,
  width: number,
  dashed = false,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.lineCap = "butt";
  ctx.setLineDash(dashed ? [6, 4] : []);
  traceRoute(ctx, points);
  ctx.stroke();
  ctx.restore();
}

/** Filled head whose tip sits on the last point, about 8px along the incoming tangent. */
export function drawArrowhead(ctx: CanvasRenderingContext2D, points: readonly RoutePt[], color: string): void {
  if (points.length < 2) return;
  const tip = points[points.length - 1]!;
  const tan = tangentAt(points);
  const bx = tip.x - tan.x * ARROW_LEN;
  const by = tip.y - tan.y * ARROW_LEN;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(bx - tan.y * ARROW_HALF, by + tan.x * ARROW_HALF);
  ctx.lineTo(bx + tan.y * ARROW_HALF, by - tan.x * ARROW_HALF);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Orthogonal wire from the live node positions. A pinned side is the only extra fact stored. */
export function drawEdge(ctx: CanvasRenderingContext2D, edge: Edge, nodes: ReadonlyMap<string, Node>, palette: ChipPalette): void {
  const a = nodes.get(edge.from);
  const b = nodes.get(edge.to);
  if (!a || !b) return;
  const points = routeNodes(a, b, edge.fromSide, edge.toSide);
  const color = edgeColor(edge, palette);
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "butt";
  ctx.setLineDash(edge.style === "async" ? [3, 3] : []);
  ctx.lineWidth = edgeWidth(edge.style);
  ctx.strokeStyle = color;
  traceRoute(ctx, points);
  ctx.stroke();
  ctx.setLineDash([]);
  drawArrowhead(ctx, points, color);
  const label = edge.label.trim();
  const mid = pathMidpoint(points);
  if (label && mid) drawWireLabel(ctx, label, mid, palette);
  ctx.restore();
}

function itemBox(item: Item, nodes: ReadonlyMap<string, Node>): Box | null {
  return itemBounds(item, nodes);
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
  selectedEdge: string | null = null,
  motion?: PaperMotion,
): void {
  const nodes = nodesById(items);
  const palette = chipPalette();
  for (const item of items) {
    if (motion?.hide.has(item.id)) continue;
    const box = itemBox(item, nodes);
    if (!box || !overlaps(box, view)) continue;
    const dim = motion?.keep && !motion.keep.has(item.id) ? PATH_DIM : 1;
    const under = item.type === "edge" && motion?.underlay.has(item.id);
    ctx.save();
    ctx.globalAlpha = under ? FLOW_UNDERLAY : dim;
    drawItem(ctx, item, nodes, palette);
    ctx.restore();
  }
  ctx.save();
  ctx.strokeStyle = SELECT;
  ctx.lineWidth = 1.5 / zoom;
  ctx.setLineDash([4 / zoom, 3 / zoom]);
  for (const item of items) {
    if (item.type !== "node" || !selectedNodes.has(item.id) || motion?.hide.has(item.id)) continue;
    const box = itemBox(item, nodes);
    if (box && overlaps(box, view)) drawSelectRect(ctx, item.x, item.y, NODE_W, NODE_H, zoom);
  }
  if (selectedEdge && !motion?.hide.has(selectedEdge)) {
    const edge = items.find((item) => item.id === selectedEdge);
    const a = edge?.type === "edge" ? nodes.get(edge.from) : undefined;
    const b = edge?.type === "edge" ? nodes.get(edge.to) : undefined;
    if (edge?.type === "edge" && a && b) {
      ctx.lineWidth = 1.5 / zoom;
      traceRoute(ctx, routeNodes(a, b, edge.fromSide, edge.toSide));
      ctx.stroke();
    }
  }
  if (selected) {
    const b = geometry(selected).box;
    drawSelectRect(ctx, b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY, zoom);
  }
  ctx.restore();
}

const GUIDE = "#ff2bd6";
const CONNECT = "#3dcc6e";

function connectInk(): string {
  if (typeof document === "undefined") return CONNECT;
  const value = getComputedStyle(document.documentElement).getPropertyValue("--connect").trim();
  return value || CONNECT;
}

/** Dashed green outline on the connect-mode source. Pad and dash stay constant screen px. */
export function drawConnectOutline(ctx: CanvasRenderingContext2D, node: { x: number; y: number }, zoom: number): void {
  const pad = 6 / zoom;
  ctx.save();
  ctx.strokeStyle = connectInk();
  ctx.lineWidth = 1.5 / zoom;
  ctx.setLineDash([5 / zoom, 3 / zoom]);
  ctx.strokeRect(node.x - pad, node.y - pad, NODE_W + pad * 2, NODE_H + pad * 2);
  ctx.restore();
}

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
  selectedEdge: string | null = null,
  motion?: PaperMotion,
): void {
  clearCanvas(ctx);
  applyView(ctx, scene.viewport, dpr);
  drawItems(ctx, scene.items, scene.viewport.zoom, view, selected, selectedNodes, selectedEdge, motion);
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
  selectedEdge: string | null = null,
  motion?: PaperMotion,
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
  drawItems(ctx, items, v.zoom, region, selected, selectedNodes, selectedEdge, motion);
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
