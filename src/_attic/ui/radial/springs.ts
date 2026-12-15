export type SpringParams = {
  stiffness: number;
  damping: number;
  mass: number;
};

export type SpringEasing = {
  easing: string;
  durationMs: number;
};

/** Bloom: ζ ≈ 0.63, ~7.6% overshoot, ~2% settle at 4/ζωₙ ≈ 310ms. */
export const BLOOM_SPRING: SpringParams = { stiffness: 420, damping: 26, mass: 1 };

/** Detent snap: slightly tighter, shorter. */
export const SNAP_SPRING: SpringParams = { stiffness: 500, damping: 30, mass: 1 };

const REST_X = 0.001;
const REST_V = 0.001;
/** 2% band — 4/ζωₙ ≈ 310ms for the bloom spring. CSS duration uses this, not the 0.001 tail. */
const BAND_X = 0.02;
const DT = 1 / 1000;
const MAX_T = 2;

export function dampingRatio(stiffness: number, damping: number, mass: number): number {
  return damping / (2 * Math.sqrt(stiffness * mass));
}

function accel(stiffness: number, damping: number, mass: number, x: number, v: number): number {
  return (-stiffness * x - damping * v) / mass;
}

function rk4(
  stiffness: number,
  damping: number,
  mass: number,
  x: number,
  v: number,
  dt: number,
): { x: number; v: number } {
  const a = accel.bind(null, stiffness, damping, mass);
  const k1x = v;
  const k1v = a(x, v);
  const k2x = v + 0.5 * dt * k1v;
  const k2v = a(x + 0.5 * dt * k1x, v + 0.5 * dt * k1v);
  const k3x = v + 0.5 * dt * k2v;
  const k3v = a(x + 0.5 * dt * k2x, v + 0.5 * dt * k2v);
  const k4x = v + dt * k3v;
  const k4v = a(x + dt * k3x, v + dt * k3v);
  return {
    x: x + (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x),
    v: v + (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v),
  };
}

/** Rest displacement x(t) from x(0)=1, x'(0)=0, until |x| and |x'| are both under 0.001. */
export function integrateSpring(
  stiffness: number,
  damping: number,
  mass: number,
): { t: number[]; x: number[]; v: number[]; durationSec: number } {
  const t = [0];
  const x = [1];
  const v = [0];
  let px = 1;
  let pv = 0;
  let time = 0;
  while (time < MAX_T) {
    const next = rk4(stiffness, damping, mass, px, pv, DT);
    time += DT;
    px = next.x;
    pv = next.v;
    t.push(time);
    x.push(px);
    v.push(pv);
    if (time > DT * 4 && Math.abs(px) < REST_X && Math.abs(pv) < REST_V) break;
  }
  return { t, x, v, durationSec: time };
}

function twoPercentSec(sim: { t: number[]; x: number[]; durationSec: number }): number {
  for (let i = 0; i < sim.t.length; i++) {
    let inside = true;
    for (let j = i; j < sim.x.length; j++) {
      if (Math.abs(sim.x[j] ?? 0) >= BAND_X) {
        inside = false;
        break;
      }
    }
    if (inside) return sim.t[i] ?? sim.durationSec;
  }
  return sim.durationSec;
}

function lerpSeries(t: number[], values: number[], at: number): number {
  if (at <= 0) return values[0] ?? 0;
  const lastT = t[t.length - 1] ?? 0;
  if (at >= lastT) return values[values.length - 1] ?? 0;
  let lo = 0;
  let hi = t.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((t[mid] ?? 0) <= at) lo = mid;
    else hi = mid;
  }
  const t0 = t[lo] ?? 0;
  const t1 = t[hi] ?? t0;
  const v0 = values[lo] ?? 0;
  const v1 = values[hi] ?? v0;
  const u = t1 === t0 ? 0 : (at - t0) / (t1 - t0);
  return v0 + (v1 - v0) * u;
}

function fmt(n: number): string {
  const rounded = Math.round(n * 10000) / 10000;
  if (Object.is(rounded, -0)) return "0";
  return String(rounded);
}

export function springProgress(
  stiffness: number,
  damping: number,
  mass: number,
  samples = 48,
): { progress: number[]; durationMs: number } {
  const sim = integrateSpring(stiffness, damping, mass);
  const durationSec = twoPercentSec(sim);
  const n = Math.max(2, Math.round(samples));
  const progress: number[] = [];
  for (let i = 0; i < n; i++) {
    const at = (i / (n - 1)) * durationSec;
    progress.push(1 - lerpSeries(sim.t, sim.x, at));
  }
  progress[0] = 0;
  progress[n - 1] = 1;
  return { progress, durationMs: Math.round(durationSec * 1000) };
}

/** CSS `linear()` easing from a rest spring, plus duration in ms. */
export function springEasing(
  stiffness: number,
  damping: number,
  mass: number,
  samples = 48,
): SpringEasing {
  const { progress, durationMs } = springProgress(stiffness, damping, mass, samples);
  return {
    easing: `linear(${progress.map(fmt).join(", ")})`,
    durationMs,
  };
}
