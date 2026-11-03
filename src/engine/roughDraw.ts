import rough from "roughjs";
import type { Drawable, Op, Options } from "roughjs/bin/core";
import { PAPER_THEMES, SLOP_OPTS, printPageFillColor, seedFromId } from "./theme";
import type { Vec2 } from "./types";
import { useUI } from "../ui/store";

let paintRough: ReturnType<typeof rough.canvas> | null = null;
let paintRoughActive = false;

export function beginRoughPaint(ctx: CanvasRenderingContext2D): void {
  paintRoughActive = true;
  paintRough = wantsRough() ? rough.canvas(ctx.canvas) : null;
}

export function endRoughPaint(): void {
  paintRoughActive = false;
  paintRough = null;
}

export function wantsRough(): boolean {
  return useUI.getState().sloppiness > 0;
}

export function currentPaper() {
  const printFill = printPageFillColor();
  if (printFill) return { ...PAPER_THEMES.paper, paper: printFill };
  return PAPER_THEMES[useUI.getState().paperTheme];
}

export function roughCanvas(ctx: CanvasRenderingContext2D) {
  if (paintRoughActive && paintRough) return paintRough;
  return rough.canvas(ctx.canvas);
}

export function sketchOptions(
  id: string,
  color: string,
  size: number,
  fill?: string | null,
  dashed?: boolean,
  strokeWidth?: number,
  fillStyle?: "solid" | "hachure" | "cross-hatch" | "crossHatch",
): Options {
  const slop = useUI.getState().sloppiness;
  const { roughness, bowing } = SLOP_OPTS[slop];
  const hatch = fillStyle === "cross-hatch" ? "crossHatch" : fillStyle;
  return {
    roughness,
    bowing,
    seed: seedFromId(id),
    stroke: color,
    strokeWidth: strokeWidth ?? Math.max(1.4, size * 0.55),
    fill: fill ?? undefined,
    fillStyle: fill ? (hatch ?? "solid") : undefined,
    strokeLineDash: dashed ? [10, 7] : undefined,
    disableMultiStroke: Boolean(dashed) || slop === 0,
  };
}

const drawableCache = new Map<string, { key: string; drawing: Drawable }>();

function cacheKey(kind: string, args: unknown[], opts: Options): string {
  return `${kind}:${JSON.stringify(args)}:${opts.seed}:${opts.stroke}:${opts.strokeWidth}:${opts.fill}:${opts.fillStyle}:${opts.roughness}`;
}

export function sketchEllipse(
  ctx: CanvasRenderingContext2D,
  id: string,
  cx: number,
  cy: number,
  w: number,
  h: number,
  opts: Options,
): void {
  const key = cacheKey("ellipse", [cx, cy, w, h], opts);
  const hit = drawableCache.get(id);
  const drawing = hit?.key === key ? hit.drawing : sketchGen.ellipse(cx, cy, w, h, opts);
  if (!hit || hit.key !== key) drawableCache.set(id, { key, drawing });
  roughCanvas(ctx).draw(drawing);
}

export function pruneDrawableCache(liveIds: Set<string>): void {
  if (drawableCache.size < 400) return;
  for (const id of drawableCache.keys()) {
    if (!liveIds.has(id)) drawableCache.delete(id);
  }
}

export function arrowPathD(points: readonly Vec2[], curveControl?: Vec2): string {
  const start = points[0];
  const end = points[points.length - 1];
  if (!start || !end) return "";
  if (curveControl) {
    return `M ${start.x} ${start.y} Q ${curveControl.x} ${curveControl.y} ${end.x} ${end.y}`;
  }
  return points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
}

const sketchGen = rough.generator();

function cubicPoint(a: Vec2, c1: Vec2, c2: Vec2, b: Vec2, t: number): Vec2 {
  const u = 1 - t;
  return {
    x: u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x,
    y: u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y,
  };
}

function polylinesFromDrawable(drawing: Drawable): Vec2[][] {
  const lines: Vec2[][] = [];
  for (const set of drawing.sets) {
    if (set.type !== "path") continue;
    let current: Vec2[] = [];
    let cx = 0;
    let cy = 0;
    for (const op of set.ops as Op[]) {
      if (op.op === "move") {
        if (current.length > 1) lines.push(current);
        cx = op.data[0] ?? 0;
        cy = op.data[1] ?? 0;
        current = [{ x: cx, y: cy }];
      } else if (op.op === "lineTo") {
        cx = op.data[0] ?? cx;
        cy = op.data[1] ?? cy;
        current.push({ x: cx, y: cy });
      } else if (op.op === "bcurveTo") {
        const x1 = op.data[0] ?? cx;
        const y1 = op.data[1] ?? cy;
        const x2 = op.data[2] ?? cx;
        const y2 = op.data[3] ?? cy;
        const x = op.data[4] ?? cx;
        const y = op.data[5] ?? cy;
        const from = { x: cx, y: cy };
        for (let i = 1; i <= 5; i++) {
          current.push(cubicPoint(from, { x: x1, y: y1 }, { x: x2, y: y2 }, { x, y }, i / 5));
        }
        cx = x;
        cy = y;
      }
    }
    if (current.length > 1) lines.push(current);
  }
  return lines;
}

/** Same wobble as the paper arrow — use this so live glow sits on the ink. */
export function sketchPathPolylines(d: string, opts: Options): Vec2[][] {
  if (!d) return [];
  return polylinesFromDrawable(sketchGen.path(d, opts));
}
