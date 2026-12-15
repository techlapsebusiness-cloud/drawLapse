import getStroke from "perfect-freehand";
import { freehandInput } from "./ink";
import { penStrokeOptions } from "./pen";
import { polylineArcLength } from "./inkStyle";
import type { Point } from "./types";

function outlineToPath(outline: number[][]): Path2D {
  const path = new Path2D();
  const first = outline[0];
  if (!first) return path;
  path.moveTo(first[0]!, first[1]!);
  for (let i = 1; i < outline.length; i++) {
    const current = outline[i];
    const next = outline[(i + 1) % outline.length];
    if (!current || !next) continue;
    path.quadraticCurveTo(
      current[0]!,
      current[1]!,
      (current[0]! + next[0]!) / 2,
      (current[1]! + next[1]!) / 2,
    );
  }
  path.closePath();
  return path;
}

/** A real pen stroke at `size`, with a pressure ramp, for the size rows. */
export function paintSizeSample(
  ctx: CanvasRenderingContext2D,
  size: number,
  color: string,
  width: number,
  height: number,
): void {
  const n = 28;
  const span = Math.max(8, width - 12);
  const amp = Math.min(height * 0.22, Math.max(1, height / 2 - size / 2 - 2));
  const points: Point[] = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    points.push({
      x: 6 + u * span,
      y: height / 2 + Math.sin(u * Math.PI * 2) * amp,
      p: 0.08 + u * 0.92,
      t: i * 32,
    });
  }
  const outline = getStroke(freehandInput(points, false), penStrokeOptions(size, polylineArcLength(points), true, true));
  if (outline.length < 3) return;
  ctx.fillStyle = color;
  ctx.fill(outlineToPath(outline));
}
