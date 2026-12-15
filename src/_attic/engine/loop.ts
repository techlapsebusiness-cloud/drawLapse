/**
 * Loop-aware animation timing.
 *
 * Interactive playback runs at the nominal rates below. Video export sets a loop length
 * and every periodic animation snaps its rate so a whole number of cycles fits inside it —
 * otherwise the last exported frame does not line up with the first and the loop visibly
 * jumps. Rates move by at most half a cycle over the clip, which is imperceptible.
 */

let loopSeconds: number | null = null;

export function getLoopSeconds(): number | null {
  return loopSeconds;
}

/** Run `fn` with a loop length active, restoring the previous value afterwards. */
export function withLoop<T>(seconds: number | null, fn: () => T): T {
  const prev = loopSeconds;
  loopSeconds = seconds && seconds > 0 ? seconds : null;
  try {
    return fn();
  } finally {
    loopSeconds = prev;
  }
}

/** Snap a cycles-per-second rate so `hz * loopSec` lands on a whole number of cycles. */
export function quantizeHz(hz: number, loopSec: number | null = loopSeconds): number {
  if (!loopSec || loopSec <= 0 || !Number.isFinite(hz) || hz <= 0) return hz;
  return Math.max(1, Math.round(hz * loopSec)) / loopSec;
}

/**
 * Snap travel speed for evenly spaced particles. The pattern repeats every time a particle
 * advances one `spacing`, so the loop is seamless when that happens a whole number of times.
 */
export function quantizeFlowSpeed(
  speed: number,
  spacing: number,
  loopSec: number | null = loopSeconds,
): number {
  if (!loopSec || loopSec <= 0 || spacing <= 0 || !Number.isFinite(speed) || speed <= 0) {
    return speed;
  }
  const cycles = Math.max(1, Math.round((loopSec * speed) / spacing));
  return (cycles * spacing) / loopSec;
}
