import { toWorld } from "./camera";
import { readStylusForce, type StylusTouchLike } from "./inkCapture";
import { readTilt } from "./tilt";
import { distPointToSegment } from "./geom";
import { computeBbox, newStrokeId } from "./scene";
import type { Point, Stroke } from "./types";

export {
  GAP_INTERPOLATE_PX,
  SAMPLE_DEDUP_PX,
  catmullRom,
  interpolateScreenGaps,
  isAppleTouchDevice,
  isStylusTouch,
  readStylusForce,
  shouldFeedTouchSample,
  shouldSkipDuplicateSample,
  stabilizerConfig,
} from "./inkCapture";
export type { NavigatorLike, SampleSource, ScreenInk, StylusTouchLike } from "./inkCapture";

export function readInkPressure(event: PointerEvent): number {
  if (event.pointerType !== "pen") return 0.5;
  const pressure = event.pressure;
  if (!Number.isFinite(pressure) || (pressure === 0 && event.buttons !== 0)) return 0.5;
  return Math.min(1, Math.max(0.02, pressure));
}

export function sampleFromPointer(event: PointerEvent, sx: number, sy: number): Point {
  const world = toWorld(sx, sy);
  const tilt = readTilt(event);
  return {
    x: world.x,
    y: world.y,
    p: readInkPressure(event),
    t: event.timeStamp,
    alt: tilt.altitude,
    az: tilt.azimuth,
  };
}

export function sampleFromTouch(touch: StylusTouchLike, sx: number, sy: number, timeStamp: number): Point {
  const world = toWorld(sx, sy);
  return {
    x: world.x,
    y: world.y,
    p: readStylusForce(touch.force),
    t: timeStamp,
    alt:
      typeof touch.altitudeAngle === "number" && Number.isFinite(touch.altitudeAngle)
        ? touch.altitudeAngle
        : Math.PI / 2,
    az:
      typeof touch.azimuthAngle === "number" && Number.isFinite(touch.azimuthAngle)
        ? touch.azimuthAngle
        : 0,
  };
}

export function predictedEvents(event: PointerEvent): PointerEvent[] {
  if (typeof event.getPredictedEvents !== "function") return [];
  try {
    const next = event.getPredictedEvents();
    return next.length > 0 ? next : [];
  } catch {
    return [];
  }
}

function alphaFor(dt: number, cutoff: number): number {
  const r = 2 * Math.PI * cutoff * dt;
  return r / (r + 1);
}

class LowPass {
  value = 0;
  ready = false;

  reset(): void {
    this.value = 0;
    this.ready = false;
  }

  next(sample: number, alpha: number): number {
    if (!this.ready) {
      this.ready = true;
      this.value = sample;
      return sample;
    }
    this.value = alpha * sample + (1 - alpha) * this.value;
    return this.value;
  }
}

/** Velocity-aware smoother: tracks fast flicks, calms slow wobble. */
export class OneEuro2D {
  private readonly x = new LowPass();
  private readonly y = new LowPass();
  private readonly dx = new LowPass();
  private readonly dy = new LowPass();
  private lastT = 0;

  private minCutoff = 1.6;
  private beta = 0.03;

  constructor(minCutoff = 1.6, beta = 0.03) {
    this.minCutoff = minCutoff;
    this.beta = beta;
  }

  configure(minCutoff: number, beta: number): void {
    this.minCutoff = minCutoff;
    this.beta = beta;
  }

  reset(): void {
    this.x.reset();
    this.y.reset();
    this.dx.reset();
    this.dy.reset();
    this.lastT = 0;
  }

  filter(x: number, y: number, t: number): { x: number; y: number } {
    if (this.lastT === 0) {
      this.lastT = t;
      this.x.next(x, 1);
      this.y.next(y, 1);
      return { x, y };
    }
    const dt = Math.max(0.001, (t - this.lastT) / 1000);
    this.lastT = t;
    const vx = (x - this.x.value) / dt;
    const vy = (y - this.y.value) / dt;
    const ad = alphaFor(dt, 1);
    const dx = this.dx.next(vx, ad);
    const dy = this.dy.next(vy, ad);
    const cutoff = this.minCutoff + this.beta * Math.hypot(dx, dy);
    const a = alphaFor(dt, cutoff);
    return { x: this.x.next(x, a), y: this.y.next(y, a) };
  }
}

export function inkWidthPressure(points: readonly Point[], index: number): number {
  const point = points[index];
  if (!point) return 0.5;
  let press = point.p;
  const prev = points[index - 1];
  if (prev && point.t !== undefined && prev.t !== undefined) {
    const dt = Math.max(1, point.t - prev.t);
    const speed = Math.hypot(point.x - prev.x, point.y - prev.y) / dt;
    press = Math.max(0.08, press * (1 - Math.min(0.32, speed * 0.09)));
  }
  if (point.alt !== undefined) {
    const tilt = 1 - Math.sin(Math.max(0, Math.min(Math.PI / 2, point.alt)));
    press = Math.min(1, press * (1 + tilt * 0.38));
  }
  return press;
}

export function freehandInput(points: readonly Point[]): number[][] {
  return points.map((point, i) => [point.x, point.y, inkWidthPressure(points, i)]);
}

function perpDist(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-8) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function rdp(points: readonly Point[], epsilon: number): Point[] {
  if (points.length <= 2) return [...points];
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length > 0) {
    const pair = stack.pop();
    if (!pair) break;
    const [start, end] = pair;
    const a = points[start];
    const b = points[end];
    if (!a || !b) continue;
    let maxD = 0;
    let maxI = start;
    for (let i = start + 1; i < end; i++) {
      const p = points[i];
      if (!p) continue;
      const d = perpDist(p, a, b);
      if (d > maxD) {
        maxD = d;
        maxI = i;
      }
    }
    if (maxD > epsilon) {
      keep[maxI] = 1;
      stack.push([start, maxI], [maxI, end]);
    }
  }
  const out: Point[] = [];
  for (let i = 0; i < points.length; i++) {
    if (!keep[i]) continue;
    const p = points[i];
    if (p) out.push(p);
  }
  return out;
}

/** Distance + Ramer–Douglas–Peucker. Wet ink stays dense; commit thins lightly. */
export function simplifyStrokePoints(points: readonly Point[], minDist = 1.0, epsilon = 0.7): Point[] {
  if (points.length <= 8) return [...points];
  const spaced: Point[] = [];
  const first = points[0];
  if (!first) return [];
  spaced.push(first);
  let last = first;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    if (!p) continue;
    if (Math.hypot(p.x - last.x, p.y - last.y) >= minDist) {
      spaced.push(p);
      last = p;
    }
  }
  const end = points[points.length - 1];
  if (end && spaced[spaced.length - 1] !== end) spaced.push(end);
  return rdp(spaced, epsilon);
}

/** Split a stroke at the closest point to (x, y). Returns 1 or 2 remainder strokes, or null. */
export function splitStrokeAt(stroke: Stroke, x: number, y: number, extra = 0): Stroke[] | null {
  const pad = stroke.size / 2 + extra;
  let best = Infinity;
  let at = -1;
  for (let i = 1; i < stroke.points.length; i++) {
    const a = stroke.points[i - 1];
    const b = stroke.points[i];
    if (!a || !b) continue;
    const d = distPointToSegment(x, y, a.x, a.y, b.x, b.y);
    if (d < best) {
      best = d;
      at = i;
    }
  }
  if (at < 1 || best > pad) return null;
  const left = stroke.points.slice(0, at + 1);
  const right = stroke.points.slice(at);
  const parts: Point[][] = [];
  if (left.length >= 2) parts.push(left);
  if (right.length >= 2) parts.push(right);
  if (parts.length === 0) return [];
  const next = parts.map((points) => ({
    ...stroke,
    id: newStrokeId(),
    points,
    bbox: computeBbox(points, stroke.size),
  }));
  // #region agent log
  fetch("http://127.0.0.1:7492/ingest/a1c36740-69e3-4ac3-bc50-342eb97292c8",{method:"POST",headers:{"Content-Type":"application/json","X-Debug-Session-Id":"3bf319"},body:JSON.stringify({sessionId:"3bf319",runId:"pre-fix",hypothesisId:"A",location:"ink.ts:splitStrokeAt",message:"splitStrokeAt ids",data:{originalId:stroke.id,partIds:next.map((p)=>p.id),partCount:next.length,best,pad},timestamp:Date.now()})}).catch(()=>{});
  // #endregion
  return next;
}
