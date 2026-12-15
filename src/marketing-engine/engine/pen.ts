import type { Point } from "./types";

/** One pen. Positions are never filtered. Width comes from pressure, speed, and tilt. */
export const PEN = {
  thinning: 0.6,
  taperIn: 6,
  taperOut: 10,
  speed: 0.28,
  tilt: 0.42,
} as const;

/** World units per millisecond at which the speed taper is fully applied. */
const SPEED_REF = 3.2;

/** Smoothstep floor so a light stylus still leaves a mark. */
export const PRESSURE_FLOOR = 0.18;

export function pressureCurve(p: number): number {
  const x = Math.max(0, Math.min(1, Number.isFinite(p) ? p : 0.5));
  const eased = x * x * (3 - 2 * x);
  return PRESSURE_FLOOR + (1 - PRESSURE_FLOOR) * eased;
}

/** 1 at rest, `1 - PEN.speed` once speed reaches SPEED_REF. */
export function speedTaper(v: number): number {
  return 1 - PEN.speed * Math.min(1, Math.max(0, v) / SPEED_REF);
}

/** 1 upright, `1 + PEN.tilt` when the pen is flat. */
export function tiltWiden(altitude: number | undefined, enabled: boolean): number {
  if (!enabled || altitude === undefined || !Number.isFinite(altitude)) return 1;
  const lie = 1 - Math.sin(Math.max(0, Math.min(Math.PI / 2, altitude)));
  return 1 + lie * PEN.tilt;
}

export function penWidth(points: readonly Point[], index: number, tiltShading: boolean): number {
  const point = points[index];
  if (!point) return pressureCurve(0.5);
  let width = pressureCurve(point.p);
  const prev = points[index - 1];
  if (prev && point.t !== undefined && prev.t !== undefined) {
    const dt = Math.max(1, point.t - prev.t);
    const v = Math.hypot(point.x - prev.x, point.y - prev.y) / dt;
    width *= speedTaper(v);
  }
  width *= tiltWiden(point.alt, tiltShading);
  return Math.max(PRESSURE_FLOOR, Math.min(1 + PEN.tilt, width));
}

export function penStrokeOptions(size: number, length: number, taperStart: boolean, taperEnd: boolean) {
  const taperLimit = Math.max(0, length * 0.4);
  return {
    size,
    thinning: PEN.thinning,
    smoothing: 0,
    streamline: 0,
    easing: (t: number) => t,
    start: { taper: taperStart ? Math.min(PEN.taperIn, taperLimit) : 0, cap: true },
    end: { taper: taperEnd ? Math.min(PEN.taperOut, taperLimit) : 0, cap: true },
    simulatePressure: false,
    last: true,
  };
}

/** Wet-only tip. A new array — the committed stroke is never extended. */
export function predictedTipPoints(real: readonly Point[], predicted: readonly Point[]): Point[] | null {
  const last = real[real.length - 1];
  if (!last || predicted.length === 0) return null;
  return [last, ...predicted];
}
