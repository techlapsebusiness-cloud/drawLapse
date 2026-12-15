export type NavigatorLike = { userAgent?: string; maxTouchPoints?: number };

export type StylusTouchLike = {
  identifier: number;
  clientX: number;
  clientY: number;
  force?: number;
  altitudeAngle?: number;
  azimuthAngle?: number;
  touchType?: string;
};

export type ScreenInk = {
  sx: number;
  sy: number;
  p: number;
  t: number;
  alt?: number;
  az?: number;
};

export type SampleSource = "pointer" | "touch" | "raw";

/** Screen-pixel gap below which a sample is a duplicate. Larger gaps are handwriting. */
export const MIN_INK_SAMPLE_PX = 0.18;
export const SAMPLE_DEDUP_PX = MIN_INK_SAMPLE_PX;
export const GAP_INTERPOLATE_PX = 8;

export function isAppleTouchDevice(nav?: NavigatorLike): boolean {
  const source = nav ?? (typeof navigator !== "undefined" ? navigator : {});
  const ua = source.userAgent ?? "";
  const points = source.maxTouchPoints ?? 0;
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && points > 1);
}

export function isStylusTouch(touch: { touchType?: string }): boolean {
  return touch.touchType === "stylus";
}

/** Pencil samples from the high-rate touch stream, never a finger or palm. */
export function shouldFeedTouchSample(
  touch: { touchType?: string },
  opts: { appleDevice: boolean; penDrawing: boolean },
): boolean {
  if (isStylusTouch(touch)) return true;
  if (touch.touchType === "direct") return false;
  return opts.penDrawing && opts.appleDevice && touch.touchType === undefined;
}

export function readStylusForce(force: number | undefined): number {
  if (force === undefined || !Number.isFinite(force) || force === 0) return 0.5;
  return Math.min(1, Math.max(0.02, force));
}

/** Every coalesced sample, or the event itself when the browser returns none. */
export function coalescedSamples<T extends { getCoalescedEvents?: () => readonly T[] }>(event: T): readonly T[] {
  if (typeof event.getCoalescedEvents === "function") {
    const samples = event.getCoalescedEvents();
    if (samples.length > 0) return samples;
  }
  return [event];
}

export function shouldSkipDuplicateSample(
  lastSx: number,
  lastSy: number,
  sx: number,
  sy: number,
  threshold = SAMPLE_DEDUP_PX,
): boolean {
  return Math.hypot(sx - lastSx, sy - lastSy) < threshold;
}

export function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

/** Fill faceted Safari pointer gaps so solid ink is a curve, not a polyline. */
export function interpolateScreenGaps(
  prevPrev: ScreenInk | null,
  last: ScreenInk,
  next: ScreenInk,
  gapPx = GAP_INTERPOLATE_PX,
): ScreenInk[] {
  const dist = Math.hypot(next.sx - last.sx, next.sy - last.sy);
  if (dist <= gapPx) return [];
  const steps = Math.min(16, Math.max(1, Math.floor(dist / (gapPx * 0.55))));
  const p0 = prevPrev ?? last;
  const out: ScreenInk[] = [];
  for (let i = 1; i <= steps; i++) {
    const u = i / (steps + 1);
    out.push({
      sx: catmullRom(p0.sx, last.sx, next.sx, next.sx, u),
      sy: catmullRom(p0.sy, last.sy, next.sy, next.sy, u),
      p: last.p + (next.p - last.p) * u,
      t: last.t + (next.t - last.t) * u,
      alt:
        last.alt !== undefined && next.alt !== undefined
          ? last.alt + (next.alt - last.alt) * u
          : (next.alt ?? last.alt),
      az:
        last.az !== undefined && next.az !== undefined
          ? last.az + (next.az - last.az) * u
          : (next.az ?? last.az),
    });
  }
  return out;
}
