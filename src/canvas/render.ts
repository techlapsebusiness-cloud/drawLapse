import type { Viewport } from "./coords";
import { outline } from "./ink";
import type { Item, Scene, Stroke, StrokePt } from "./scene";

export type Box = { minX: number; minY: number; maxX: number; maxY: number };
type Cached = { path: Path2D; box: Box };

const cache = new WeakMap<Stroke, Cached>();

function toPath(poly: readonly { x: number; y: number }[]): Path2D {
  const path = new Path2D();
  if (poly.length === 0) return path;
  path.moveTo(poly[0]!.x, poly[0]!.y);
  for (let i = 1; i < poly.length; i++) path.lineTo(poly[i]!.x, poly[i]!.y);
  path.closePath();
  return path;
}

function boxOf(poly: readonly { x: number; y: number }[]): Box {
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const p of poly) {
    if (p.x < box.minX) box.minX = p.x;
    if (p.y < box.minY) box.minY = p.y;
    if (p.x > box.maxX) box.maxX = p.x;
    if (p.y > box.maxY) box.maxY = p.y;
  }
  return box;
}

/** World-space geometry, built once per stroke; pan and zoom reuse it. */
function geometry(stroke: Stroke): Cached {
  let hit = cache.get(stroke);
  if (!hit) {
    const poly = outline(stroke.pts, stroke.size);
    hit = { path: toPath(poly), box: boxOf(poly) };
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

export function drawItem(ctx: CanvasRenderingContext2D, item: Item): void {
  switch (item.type) {
    case "stroke":
      ctx.fillStyle = item.color;
      ctx.fill(geometry(item).path);
  }
}

const overlaps = (a: Box, b: Box): boolean => !(a.maxX < b.minX || a.minX > b.maxX || a.maxY < b.minY || a.minY > b.maxY);

function drawItems(ctx: CanvasRenderingContext2D, items: readonly Item[], zoom: number, view: Box, selected: Stroke | null): void {
  for (const item of items) {
    if (overlaps(geometry(item).box, view)) drawItem(ctx, item);
  }
  if (selected) {
    const b = geometry(selected).box;
    const pad = 4 / zoom;
    ctx.strokeStyle = "#6965db";
    ctx.lineWidth = 1.5 / zoom;
    ctx.setLineDash([4 / zoom, 3 / zoom]);
    ctx.strokeRect(b.minX - pad, b.minY - pad, b.maxX - b.minX + pad * 2, b.maxY - b.minY + pad * 2);
    ctx.setLineDash([]);
  }
}

/** Full redraw of committed items. `view` is the visible world rect, for culling. */
export function paintPaper(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  dpr: number,
  view: Box,
  selected: Stroke | null,
): void {
  clearCanvas(ctx);
  applyView(ctx, scene.viewport, dpr);
  drawItems(ctx, scene.items, scene.viewport.zoom, view, selected);
}

/** Redraws only the world rect `region`, leaving every pixel outside it untouched. */
export function paintRegion(
  ctx: CanvasRenderingContext2D,
  items: readonly Item[],
  v: Viewport,
  dpr: number,
  region: Box,
  selected: Stroke | null,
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
  drawItems(ctx, items, v.zoom, region, selected);
  ctx.restore();
}

/** The in-progress stroke plus its predicted tip. Nothing here is committed. */
export function paintWet(
  ctx: CanvasRenderingContext2D,
  v: Viewport,
  dpr: number,
  pts: readonly StrokePt[],
  predicted: readonly StrokePt[],
  color: string,
  size: number,
): void {
  clearCanvas(ctx);
  if (pts.length === 0) return;
  applyView(ctx, v, dpr);
  ctx.fillStyle = color;
  ctx.fill(toPath(outline(predicted.length ? [...pts, ...predicted] : pts, size, false)));
}
