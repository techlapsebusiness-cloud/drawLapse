import { PATTERN_DOT_R, PATTERN_MAX_ALPHA, patternColor, patternSpacing, type BgPattern } from "./background";
import { peakWidth, solidOutline, strokeMarks } from "./ink";
import { applyView, drawItem, nodesById, replaceInkSwap, type Box } from "./render";
import { routeNodes } from "./route";
import { NODE_H, NODE_W, type Item, type Scene, type Stroke } from "./scene";
import { THEME_INK, THEME_PAPER, type Theme } from "../ui/settings";

/** Padding around the ink, in world units. A 3× export multiplies it to 96px. */
export const EXPORT_PAD = 32;

export type ExportLook = {
  /** The canvas theme. Export paints this background, pattern and ink. */
  theme: Theme;
  /** PNG only. 1, 2 or 3. */
  scale?: number;
  pattern?: BgPattern;
  gap?: number;
  contrast?: number;
  transparent?: boolean;
  /** Fit the longer side to this many pixels. Used by thumbnails. Ignores `scale`. */
  maxDim?: number;
};

function empty(): Box {
  return { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
}

function grow(box: Box, x: number, y: number, r = 0): void {
  if (x - r < box.minX) box.minX = x - r;
  if (y - r < box.minY) box.minY = y - r;
  if (x + r > box.maxX) box.maxX = x + r;
  if (y + r > box.maxY) box.maxY = y + r;
}

/** Diameter of the thickest ink. Patterns are the nominal width; solid follows the nib. */
function maxWidth(stroke: Stroke): number {
  if (!(stroke.size > 0)) return 0;
  if (stroke.style !== "solid") return stroke.size;
  return peakWidth(stroke.pts, stroke.size);
}

/**
 * Points expanded by half the peak width, then the rendered outline or stamps.
 * The outline covers miters and curves that sit outside the samples.
 */
function strokeBounds(stroke: Stroke): Box {
  const box = empty();
  const half = maxWidth(stroke) / 2;
  for (const p of stroke.pts) grow(box, p.x, p.y, half);
  if (stroke.style === "solid") {
    for (const p of solidOutline(stroke.pts, stroke.size)) grow(box, p.x, p.y);
  } else {
    for (const mark of strokeMarks(stroke.pts, stroke.size, stroke.style)) {
      if (mark.kind === "dot") grow(box, mark.x, mark.y, mark.w / 2);
      else for (const p of mark.pts) grow(box, p.x, p.y, mark.w / 2);
    }
  }
  return box;
}

/** The drawing's bounds plus padding. Null when there is nothing to frame. */
export function contentBox(items: readonly Item[], pad = EXPORT_PAD): Box | null {
  const box = empty();
  const nodes = nodesById(items);
  for (const item of items) {
    if (item.type === "node") {
      grow(box, item.x, item.y);
      grow(box, item.x + NODE_W, item.y + NODE_H);
      continue;
    }
    if (item.type === "edge") {
      const a = nodes.get(item.from);
      const b = nodes.get(item.to);
      if (a && b) for (const point of routeNodes(a, b, item.fromSide, item.toSide)) grow(box, point.x, point.y);
      continue;
    }
    if (item.type !== "stroke") continue;
    const b = strokeBounds(item);
    if (!Number.isFinite(b.minX)) continue;
    grow(box, b.minX, b.minY);
    grow(box, b.maxX, b.maxY);
  }
  if (!Number.isFinite(box.minX)) return null;
  return { minX: box.minX - pad, minY: box.minY - pad, maxX: box.maxX + pad, maxY: box.maxY + pad };
}

const emptyCache = new WeakMap<Scene, { n: number; at: number; empty: boolean }>();

/** True when the scene has no ink. Cached on the scene so a pan does not remeasure. */
export function sceneIsEmpty(scene: Scene): boolean {
  const hit = emptyCache.get(scene);
  if (hit && hit.n === scene.items.length && hit.at === scene.updatedAt) return hit.empty;
  const empty = contentBox(scene.items) === null;
  emptyCache.set(scene, { n: scene.items.length, at: scene.updatedAt, empty });
  return empty;
}

/** Bitmap size of a framed box. An integer scale is an exact multiple of the 1× size. */
export function exportPixels(box: Box, scale = 1): { width: number; height: number } {
  const w = Math.max(1, Math.round(box.maxX - box.minX));
  const h = Math.max(1, Math.round(box.maxY - box.minY));
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}

function inkFor(theme: Theme): Map<string, string> {
  const other = theme === "night" ? "paper" : "night";
  return new Map([[THEME_INK[other], THEME_INK[theme]]]);
}

/**
 * An offscreen canvas of the ink, plus padding. Null when there is nothing to draw.
 * `scale` is 1, 2 or 3. `maxDim` fits a thumbnail and ignores `scale`.
 */
export function renderBounds(scene: Scene, look: ExportLook): HTMLCanvasElement | null {
  const box = contentBox(scene.items);
  if (!box) return null;
  const theme = look.theme;
  const worldW = box.maxX - box.minX;
  const worldH = box.maxY - box.minY;
  const scale = look.maxDim ? look.maxDim / Math.max(worldW, worldH) : (look.scale ?? 1);
  const size = exportPixels(box, scale);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  if (!look.transparent) {
    ctx.fillStyle = THEME_PAPER[theme];
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  const prev = replaceInkSwap(inkFor(theme));
  try {
    applyView(ctx, { x: box.minX, y: box.minY, zoom: 1 }, size.width / worldW);
    if (!look.transparent) paintPattern(ctx, box, look);
    const nodes = nodesById(scene.items);
    for (const item of scene.items) drawItem(ctx, item, nodes);
  } finally {
    replaceInkSwap(prev);
  }
  return canvas;
}

function paintPattern(ctx: CanvasRenderingContext2D, box: Box, look: ExportLook): void {
  const pattern = look.pattern ?? "none";
  if (pattern === "none") return;
  const tile = patternSpacing(look.gap ?? 22);
  ctx.save();
  ctx.fillStyle = patternColor(THEME_INK[look.theme], look.contrast ?? 0.5);
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = 1;
  if (pattern === "dots") {
    const r = PATTERN_DOT_R;
    const i0 = Math.floor((box.minX - r) / tile);
    const i1 = Math.ceil((box.maxX + r) / tile);
    const j0 = Math.floor((box.minY - r) / tile);
    const j1 = Math.ceil((box.maxY + r) / tile);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        ctx.beginPath();
        ctx.arc(i * tile, j * tile, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    ctx.beginPath();
    const y0 = Math.floor((box.minY - 1) / tile);
    const y1 = Math.ceil((box.maxY + 1) / tile);
    for (let n = y0; n <= y1; n++) {
      const y = n * tile + 0.5;
      ctx.moveTo(box.minX, y);
      ctx.lineTo(box.maxX, y);
    }
    if (pattern === "grid") {
      const x0 = Math.floor((box.minX - 1) / tile);
      const x1 = Math.ceil((box.maxX + 1) / tile);
      for (let n = x0; n <= x1; n++) {
        const x = n * tile + 0.5;
        ctx.moveTo(x, box.minY);
        ctx.lineTo(x, box.maxY);
      }
    }
    ctx.stroke();
  }
  ctx.restore();
}

function num(n: number): string {
  return String(Math.round(n * 100) / 100);
}

function pathOf(pts: readonly { x: number; y: number }[]): string {
  if (pts.length === 0) return "";
  const [first, ...rest] = pts;
  return `M${num(first!.x)} ${num(first!.y)}` + rest.map((p) => `L${num(p.x)} ${num(p.y)}`).join("");
}

function paintColor(color: string, theme: Theme): string {
  return inkFor(theme).get(color) ?? color;
}

/** SVG re-rendered from the scene. Dots are circles. Dashes are stroked paths with round caps. */
export function sceneSvg(scene: Scene, look: ExportLook): string | null {
  const box = contentBox(scene.items);
  if (!box) return null;
  const theme = look.theme;
  const w = box.maxX - box.minX;
  const h = box.maxY - box.minY;
  const parts: string[] = [];
  const pattern = svgPattern(look);
  if (pattern) parts.push(pattern);
  if (!look.transparent) {
    parts.push(`<rect x="${num(box.minX)}" y="${num(box.minY)}" width="${num(w)}" height="${num(h)}" fill="${THEME_PAPER[theme]}"/>`);
    if (pattern) parts.push(`<rect x="${num(box.minX)}" y="${num(box.minY)}" width="${num(w)}" height="${num(h)}" fill="url(#bg)"/>`);
  }
  for (const item of scene.items) {
    if (item.type !== "stroke") continue;
    const color = paintColor(item.color, theme);
    const opacity = item.opacity === 1 ? "" : ` opacity="${num(item.opacity)}"`;
    if (item.style === "solid") {
      const d = pathOf(solidOutline(item.pts, item.size));
      if (d) parts.push(`<path d="${d}Z" fill="${color}"${opacity}/>`);
      continue;
    }
    for (const mark of strokeMarks(item.pts, item.size, item.style)) {
      if (mark.kind === "dot") {
        parts.push(`<circle cx="${num(mark.x)}" cy="${num(mark.y)}" r="${num(mark.w / 2)}" fill="${color}"${opacity}/>`);
      } else {
        parts.push(
          `<path d="${pathOf(mark.pts)}" fill="none" stroke="${color}" stroke-width="${num(mark.w)}" stroke-linecap="round" stroke-linejoin="round"${opacity}/>`,
        );
      }
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="${num(box.minX)} ${num(box.minY)} ${num(w)} ${num(h)}" width="${num(w)}" height="${num(h)}">${parts.join("")}</svg>\n`;
}

/** A `<pattern>` aligned to the same world lattice as the canvas. Null when there is nothing to tile. */
function svgPattern(look: ExportLook): string | null {
  const pattern = look.pattern ?? "none";
  if (look.transparent || pattern === "none") return null;
  const tile = patternSpacing(look.gap ?? 22);
  const t = num(tile);
  const color = patternColor(THEME_INK[look.theme], look.contrast ?? 0.5);
  const shift = pattern === "dots" ? num(-tile / 2) : "0";
  const body =
    pattern === "dots"
      ? `<circle cx="${num(tile / 2)}" cy="${num(tile / 2)}" r="${PATTERN_DOT_R}" fill="${color}"/>`
      : `<path d="M0 0.5H${t}${pattern === "grid" ? `M0.5 0V${t}` : ""}" stroke="${color}" stroke-width="1" fill="none"/>`;
  return `<defs><pattern id="bg" patternUnits="userSpaceOnUse" x="${shift}" y="${shift}" width="${t}" height="${t}">${body}</pattern></defs>`;
}

const KAPPA = 0.5522847498;

/** One page, sized to the content at 1×. Paths are the same stamps as the SVG. */
export function scenePdf(scene: Scene, look: ExportLook): Uint8Array | null {
  const box = contentBox(scene.items);
  if (!box) return null;
  const theme = look.theme;
  const w = box.maxX - box.minX;
  const h = box.maxY - box.minY;
  const pattern = look.pattern ?? "none";
  const cmds: string[] = [];
  cmds.push("q");
  cmds.push(`1 0 0 -1 ${num(-box.minX)} ${num(h + box.minY)} cm`);
  cmds.push("1 J 1 j");
  const paper = hexRgb(THEME_PAPER[theme]);
  cmds.push(`${paper} rg`);
  cmds.push(`${num(box.minX)} ${num(box.minY)} ${num(w)} ${num(h)} re f`);
  if (pattern !== "none") cmds.push(pdfPattern(box, pattern, look.gap ?? 22, hexRgb(THEME_INK[theme])));
  for (const item of scene.items) {
    if (item.type !== "stroke") continue;
    const rgb = hexRgb(paintColor(item.color, theme));
    cmds.push(`${rgb} rg ${rgb} RG`);
    if (item.opacity !== 1) cmds.push(`/GS${Math.round(item.opacity * 100)} gs`);
    if (item.style === "solid") {
      const pts = solidOutline(item.pts, item.size);
      if (pts.length > 0) cmds.push(`${poly(pts)} h f`);
      continue;
    }
    for (const mark of strokeMarks(item.pts, item.size, item.style)) {
      if (mark.kind === "dot") cmds.push(`${circle(mark.x, mark.y, mark.w / 2)} f`);
      else cmds.push(`${num(mark.w)} w ${poly(mark.pts)} S`);
    }
  }
  cmds.push("Q");
  const stream = cmds.join("\n");
  const states = uniqueOpacities(scene).map((o) => `/GS${Math.round(o * 100)} << /Type /ExtGState /ca ${o} /CA ${o} >>`);
  if (pattern !== "none") {
    const alpha = num(PATTERN_MAX_ALPHA * (look.contrast ?? 0.5));
    states.push(`/GPbg << /Type /ExtGState /ca ${alpha} /CA ${alpha} >>`);
  }
  const resources = states.length > 0 ? ` /Resources << /ExtGState << ${states.join(" ")} >> >>` : "";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(w)} ${num(h)}]${resources} /Contents 4 0 R >>`,
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let body = "%PDF-1.4\n";
  const offsets: number[] = [0];
  objects.forEach((obj, i) => {
    offsets.push(body.length);
    body += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n`;
  body += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i++) body += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(body);
}

function uniqueOpacities(scene: Scene): number[] {
  const set = new Set<number>();
  for (const item of scene.items) if (item.type === "stroke" && item.opacity !== 1) set.add(item.opacity);
  return [...set];
}

function hexRgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return `${num(r)} ${num(g)} ${num(b)}`;
}

function poly(pts: readonly { x: number; y: number }[]): string {
  if (pts.length === 0) return "";
  const [first, ...rest] = pts;
  return `${num(first!.x)} ${num(first!.y)} m ` + rest.map((p) => `${num(p.x)} ${num(p.y)} l`).join(" ");
}

function circle(x: number, y: number, r: number): string {
  const k = r * KAPPA;
  return [
    `${num(x + r)} ${num(y)} m`,
    `${num(x + r)} ${num(y + k)} ${num(x + k)} ${num(y + r)} ${num(x)} ${num(y + r)} c`,
    `${num(x - k)} ${num(y + r)} ${num(x - r)} ${num(y + k)} ${num(x - r)} ${num(y)} c`,
    `${num(x - r)} ${num(y - k)} ${num(x - k)} ${num(y - r)} ${num(x)} ${num(y - r)} c`,
    `${num(x + k)} ${num(y - r)} ${num(x + r)} ${num(y - k)} ${num(x + r)} ${num(y)} c`,
  ].join(" ");
}

/** Pattern tiles in the same world space as the strokes. */
function pdfPattern(box: Box, pattern: BgPattern, gap: number, rgb: string): string {
  const tile = patternSpacing(gap);
  const cmds = ["q", "/GPbg gs", `${rgb} rg ${rgb} RG`];
  if (pattern === "dots") {
    const r = PATTERN_DOT_R;
    const i0 = Math.floor((box.minX - r) / tile);
    const i1 = Math.ceil((box.maxX + r) / tile);
    const j0 = Math.floor((box.minY - r) / tile);
    const j1 = Math.ceil((box.maxY + r) / tile);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) cmds.push(`${circle(i * tile, j * tile, r)} f`);
    }
  } else {
    cmds.push("1 w");
    const y0 = Math.floor((box.minY - 1) / tile);
    const y1 = Math.ceil((box.maxY + 1) / tile);
    for (let n = y0; n <= y1; n++) {
      const y = n * tile + 0.5;
      cmds.push(`${num(box.minX)} ${num(y)} m ${num(box.maxX)} ${num(y)} l S`);
    }
    if (pattern === "grid") {
      const x0 = Math.floor((box.minX - 1) / tile);
      const x1 = Math.ceil((box.maxX + 1) / tile);
      for (let n = x0; n <= x1; n++) {
        const x = n * tile + 0.5;
        cmds.push(`${num(x)} ${num(box.minY)} m ${num(x)} ${num(box.maxY)} l S`);
      }
    }
  }
  cmds.push("Q");
  return cmds.join("\n");
}
