import { LaserPointer } from "@excalidraw/laser-pointer";
import { scheduleFrame } from "./frame";

/** Matches Excalidraw `DEFAULT_LASER_COLOR`. */
const LASER_COLOR = "red";
const DECAY_TIME = 1000;
const DECAY_LENGTH = 50;
const STROKE_SIZE = 2;

const easeOut = (k: number): number => 1 - (1 - k) ** 4;

function trailOptions() {
  return {
    size: STROKE_SIZE,
    simplify: 0.65,
    streamline: 0.4,
    sizeMapping: (c: { pressure: number; totalLength: number; currentIndex: number }) => {
      const t = Math.max(0, 1 - (performance.now() - c.pressure) / DECAY_TIME);
      const l = (DECAY_LENGTH - Math.min(DECAY_LENGTH, c.totalLength - c.currentIndex)) / DECAY_LENGTH;
      return Math.min(easeOut(l), easeOut(t));
    },
  };
}

function createTrail(): LaserPointer {
  return new LaserPointer(trailOptions());
}

let current: LaserPointer | null = null;
let lastX = 0;
let lastY = 0;
let currentPoints = 0;
const past: LaserPointer[] = [];
const MIN_STEP = 1.25;
const MAX_POINTS = 420;

export function laserHasWork(): boolean {
  return current !== null || past.length > 0;
}

export function beginLaserTrail(x: number, y: number): void {
  current = createTrail();
  currentPoints = 1;
  lastX = x;
  lastY = y;
  current.addPoint([x, y, performance.now()]);
  scheduleFrame();
}

export function appendLaserTrail(x: number, y: number): void {
  if (!current) return;
  if (currentPoints >= MAX_POINTS) return;
  if (Math.hypot(x - lastX, y - lastY) < MIN_STEP) return;
  lastX = x;
  lastY = y;
  currentPoints += 1;
  current.addPoint([x, y, performance.now()]);
  scheduleFrame();
}

export function endLaserTrail(): void {
  if (!current) return;
  current.close();
  current.options.keepHead = false;
  past.push(current);
  current = null;
  currentPoints = 0;
  scheduleFrame();
}

export function clearLaserTrails(): void {
  past.length = 0;
  current = null;
}

function fillOutline(ctx: CanvasRenderingContext2D, outline: readonly [number, number, number][]): void {
  const first = outline[0];
  if (!first || outline.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(first[0], first[1]);
  for (let i = 1; i < outline.length - 1; i++) {
    const p = outline[i];
    const n = outline[i + 1];
    if (!p || !n) continue;
    ctx.quadraticCurveTo(p[0], p[1], (p[0] + n[0]) / 2, (p[1] + n[1]) / 2);
  }
  const last = outline[outline.length - 1];
  if (last) ctx.lineTo(last[0], last[1]);
  ctx.closePath();
  ctx.fill();
}

function drawTrail(ctx: CanvasRenderingContext2D, trail: LaserPointer, scale: number): boolean {
  const outline = trail.getStrokeOutline(STROKE_SIZE / Math.max(scale, 0.05));
  if (outline.length === 0) return false;
  fillOutline(ctx, outline);
  return true;
}

export function drawLaser(ctx: CanvasRenderingContext2D, _now: number, scale: number): void {
  ctx.save();
  ctx.fillStyle = LASER_COLOR;
  let i = 0;
  while (i < past.length) {
    if (drawTrail(ctx, past[i]!, scale)) i += 1;
    else past.splice(i, 1);
  }
  if (current) drawTrail(ctx, current, scale);
  ctx.restore();
}
