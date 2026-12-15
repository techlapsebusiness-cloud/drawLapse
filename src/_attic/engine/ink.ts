import { toWorld } from "./camera";
import { readStylusForce, type StylusTouchLike } from "./inkCapture";
import { readTilt } from "./tilt";
import { distPointToSegment } from "./geom";
import { computeBbox, newStrokeId } from "./scene";
import { penWidth } from "./pen";
import type { Point, Stroke } from "./types";

export {
  GAP_INTERPOLATE_PX,
  MIN_INK_SAMPLE_PX,
  SAMPLE_DEDUP_PX,
  catmullRom,
  coalescedSamples,
  interpolateScreenGaps,
  isAppleTouchDevice,
  isStylusTouch,
  readStylusForce,
  shouldFeedTouchSample,
  shouldSkipDuplicateSample,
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

export function inkWidthPressure(points: readonly Point[], index: number, tiltShading = true): number {
  return penWidth(points, index, tiltShading);
}

export function freehandInput(points: readonly Point[], tiltShading = true): number[][] {
  return points.map((point, i) => [point.x, point.y, penWidth(points, i, tiltShading)]);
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
