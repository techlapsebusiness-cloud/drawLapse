import { strokePt, type StrokePt, type StrokeStyle } from "./scene";

/** The one pen. Solid positions are stored as sampled. Pattern centerlines are smoothed at draw time. */
export const PEN = { thinning: 0.6, taperIn: 6, taperOut: 10, speed: 0.28, tilt: 0.42 } as const;

/** Screen px. Only true duplicates are dropped. */
export const DROP_PX = 0.18;

/** Normalised speed (nib widths per ms) at which speed thinning saturates. */
const SPEED_REF = 1.6;
/** Weight of the newest sample in the speed average. Smooths width, not position. */
const SPEED_EMA = 0.35;
/** Width at the very tip of a taper, as a share of the full width, so short flicks keep their length. */
const TAPER_TIP = 0.35;
/** A taper never takes more than this share of the stroke's length. */
const TAPER_MAX_SHARE = 0.3;
const CAP_STEPS = 8;
const DOT_STEPS = 20;
const SHARP_DOT = 0.5;
const MITER_MAX = 2;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
export const smoothstep = (v: number): number => {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
};

/** Pressure through a smoothstep. The thinning floor keeps light strokes visible. */
export function pressureFactor(p: number): number {
  return 1 - PEN.thinning * (1 - smoothstep(p));
}

/** Upright (π/2) is 1; laying the pencil over widens the mark. */
export function tiltFactor(alt: number): number {
  const lay = Math.cos(Math.min(Math.PI / 2, Math.max(0, alt)));
  return 1 + 2 * PEN.tilt * lay;
}

/** Fast thins. Speed is measured in nib widths per ms, so it does not depend on zoom. */
export function speedFactor(normSpeed: number): number {
  return 1 - PEN.speed * clamp01(normSpeed / SPEED_REF);
}

export type Pt = { x: number; y: number };
type Disc = { x: number; y: number; r: number };

/** Half-widths from pressure, speed and tilt only, before any taper. */
function baseRadii(pts: readonly StrokePt[], size: number): number[] {
  const out = new Array<number>(pts.length);
  let speed = 0;
  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i]!;
    if (i > 0) {
      const prev = pts[i - 1]!;
      const dt = Math.max(1, pt.t - prev.t);
      const v = Math.hypot(pt.x - prev.x, pt.y - prev.y) / size / dt;
      speed = speed + SPEED_EMA * (v - speed);
    }
    out[i] = (size / 2) * pressureFactor(pt.p) * speedFactor(speed) * tiltFactor(pt.alt);
  }
  return out;
}

/** Tapers `base` over the length of `pts`, then raises every radius to `floor`. */
function tapered(pts: readonly Pt[], base: readonly number[], size: number, taperEnd: boolean): number[] {
  const n = pts.length;
  const dist = new Array<number>(n).fill(0);
  for (let i = 1; i < n; i++) dist[i] = dist[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
  const total = dist[n - 1] ?? 0;
  const tin = Math.min((PEN.taperIn * size) / 2, total * TAPER_MAX_SHARE);
  const tout = Math.min((PEN.taperOut * size) / 2, total * TAPER_MAX_SHARE);
  return base.map((r, i) => {
    let taper = 1;
    if (tin > 0 && dist[i]! < tin) taper *= TAPER_TIP + (1 - TAPER_TIP) * smoothstep(dist[i]! / tin);
    if (taperEnd && tout > 0 && total - dist[i]! < tout) {
      taper *= TAPER_TIP + (1 - TAPER_TIP) * smoothstep((total - dist[i]!) / tout);
    }
    return r * taper;
  });
}

/** Half-widths per sample. `taperEnd` is false while the stroke is still wet. */
export function radii(pts: readonly StrokePt[], size: number, taperEnd = true): number[] {
  return tapered(pts, baseRadii(pts, size), size, taperEnd);
}

/**
 * Peak diameter after pressure, speed and tilt, before taper.
 * A single sample is never thinner than the outline's dot floor.
 */
export function peakWidth(pts: readonly StrokePt[], size: number): number {
  if (pts.length === 0 || !(size > 0)) return 0;
  let peak = pts.length === 1 ? size * 0.2 : 0;
  for (const r of baseRadii(pts, size)) if (r > peak) peak = r;
  return peak * 2;
}

/** One mark of a pattern: `on` is the length of the dash's centreline (0 is a dot), `off` the advance after it. */
export type PatternStep = { on: number; off: number };

/**
 * Patterns in multiples of the stroke's nominal width. The rhythm never follows local width
 * (it would stretch with pressure) and is never multiplied by zoom.
 */
export const PATTERNS: Record<StrokeStyle, readonly PatternStep[] | null> = {
  solid: null,
  dash: [{ on: 4, off: 3 }],
  dot: [{ on: 0, off: 2.4 }],
  dashdot: [
    { on: 4, off: 2 },
    { on: 0, off: 2 },
  ],
};

/** No mark is thinner than this share of the nominal width, so small marks stay visible. */
export const MARK_FLOOR = 0.55;
/**
 * Pattern centerlines drop wobble smaller than this share of the nominal width.
 * At a 3px pen that is 0.75 CSS px, at any zoom, because nominal width scales as 1/zoom.
 */
export const PATTERN_SMOOTH = 0.25;
/** Resample spacing in world units: 0.75, finer for thin strokes so a mark is never more than a quarter width off. */
export const resampleStep = (size: number): number => Math.min(0.75, size / 4);

/**
 * Draw-time only. A triangular average over the point and two neighbours each side,
 * then points closer than `PATTERN_SMOOTH * size` are dropped. Straight lines stay
 * straight. Stored samples are not modified. Solid strokes do not call this.
 */
export function preparePatternPoints(pts: readonly StrokePt[], size: number): StrokePt[] {
  if (pts.length < 3) return pts.slice();
  const n = pts.length;
  const radius = 2;
  const smoothed: StrokePt[] = new Array(n);
  for (let i = 0; i < n; i++) {
    if (i === 0 || i === n - 1) {
      smoothed[i] = pts[i]!;
      continue;
    }
    let sx = 0;
    let sy = 0;
    let wsum = 0;
    for (let k = -radius; k <= radius; k++) {
      const j = Math.min(n - 1, Math.max(0, i + k));
      const w = radius + 1 - Math.abs(k);
      sx += pts[j]!.x * w;
      sy += pts[j]!.y * w;
      wsum += w;
    }
    const src = pts[i]!;
    smoothed[i] = strokePt(sx / wsum, sy / wsum, src.p, src.t, src.alt);
  }
  const eps = Math.max(1e-6, PATTERN_SMOOTH * size);
  const out: StrokePt[] = [smoothed[0]!];
  for (let i = 1; i < n; i++) {
    const a = out[out.length - 1]!;
    const b = smoothed[i]!;
    if (Math.hypot(b.x - a.x, b.y - a.y) >= eps) out.push(b);
  }
  return out;
}

/**
 * A stamp along the path, one width for the whole mark. A dot is a filled circle of diameter
 * `w`; a dash is a polyline along the path, stroked at `w` with round caps.
 */
export type Mark = { kind: "dot"; x: number; y: number; w: number } | { kind: "dash"; pts: Pt[]; w: number };

/**
 * Walks `path` at uniform arc length, interpolating position and radius. `d[i]` is the arc
 * length at `out[i]`; only the final step may be shorter than `step`.
 */
export function resample(path: readonly Disc[], step: number): { pts: Disc[]; d: number[] } {
  const first = path[0];
  if (!first) return { pts: [], d: [] };
  const pts: Disc[] = [first];
  const d: number[] = [0];
  let walked = 0;
  let need = step;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    let at = 0;
    while (len - at >= need) {
      at += need;
      const t = at / len;
      pts.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, r: a.r + (b.r - a.r) * t });
      d.push(walked + at);
      need = step;
    }
    need -= len - at;
    walked += len;
  }
  const last = path[path.length - 1]!;
  if (walked - d[d.length - 1]! > 1e-9) {
    pts.push(last);
    d.push(walked);
  }
  return { pts, d };
}

function atDist(path: readonly Disc[], d: readonly number[], dist: number): Disc {
  const last = d.length - 1;
  if (dist <= 0) return path[0]!;
  if (dist >= d[last]!) return path[last]!;
  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (d[mid]! <= dist) lo = mid;
    else hi = mid;
  }
  const span = d[hi]! - d[lo]!;
  const t = span === 0 ? 0 : (dist - d[lo]!) / span;
  const a = path[lo]!;
  const b = path[hi]!;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, r: a.r + (b.r - a.r) * t };
}

/** The dash from `a` to `b` along the resampled path, split exactly at those distances. */
function dashPts(path: readonly Disc[], d: readonly number[], a: number, b: number): Pt[] {
  const start = atDist(path, d, a);
  const end = atDist(path, d, b);
  const out: Pt[] = [{ x: start.x, y: start.y }];
  for (let i = 0; i < path.length; i++) {
    if (d[i]! > a + 1e-6 && d[i]! < b - 1e-6) out.push({ x: path[i]!.x, y: path[i]!.y });
  }
  const tail = out[out.length - 1]!;
  if (Math.hypot(end.x - tail.x, end.y - tail.y) > 1e-6) out.push({ x: end.x, y: end.y });
  return out;
}

/**
 * Stamps a patterned stroke. The centreline is smoothed first, then a Catmull-Rom through
 * what remains, resampled at uniform arc length. Marks are cut exactly on that length, from
 * the first sample, so a redraw or a longer wet stroke does not move earlier marks. Every
 * mark is the nominal width. Pressure, speed and tilt stay on solid strokes only.
 * The last two arguments match the solid outline signature; patterns ignore them.
 */
export function strokeMarks(pts: readonly StrokePt[], size: number, style: StrokeStyle, _taperEnd = true, _taper = true): Mark[] {
  const pattern = PATTERNS[style];
  if (!pattern || pts.length === 0 || !(size > 0)) return [];
  const src = preparePatternPoints(pts, size);
  const r = src.map(() => size / 2);
  const step = resampleStep(size);
  const { pts: path, d } = resample(densify(src, r, step), step);
  const total = d[d.length - 1] ?? 0;
  if (path.length < 2 || total <= 1e-9) return [{ kind: "dot", x: path[0]!.x, y: path[0]!.y, w: size }];
  const marks: Mark[] = [];
  let pos = 0;
  for (let k = 0; pos <= total + 1e-9; k = (k + 1) % pattern.length) {
    const { on, off } = pattern[k]!;
    const advance = (on + off) * size;
    if (!(advance > 0)) break;
    const len = Math.min(on * size, Math.max(0, total - pos));
    if (on === 0) {
      const c = atDist(path, d, Math.min(pos, total));
      marks.push({ kind: "dot", x: c.x, y: c.y, w: size });
    } else if (len > 1e-6) {
      const piece = dashPts(path, d, pos, pos + len);
      if (piece.length >= 2) marks.push({ kind: "dash", pts: piece, w: size });
      else marks.push({ kind: "dot", x: piece[0]!.x, y: piece[0]!.y, w: size });
    }
    pos += advance;
  }
  return marks;
}

/** Solid strokes only: one closed outline. `taper` false is for previews. */
export function solidOutline(pts: readonly StrokePt[], size: number, taperEnd = true, taper = true): Pt[] {
  if (pts.length === 0) return [];
  return outlineDiscs(pts, taper ? radii(pts, size, taperEnd) : baseRadii(pts, size), size);
}

const lerp = (a: number, b: number, ta: number, tb: number, t: number): number => (ta === tb ? a : a + ((b - a) * (t - ta)) / (tb - ta));

/**
 * Inserts render-only points on a centripetal Catmull-Rom curve through the samples where they
 * are far apart. Every original sample stays exactly where it was drawn. Centripetal (knots at
 * the square root of chord length) because Pencil samples are unevenly spaced, and the uniform
 * form overshoots and doubles back there, which would bunch dashes and dots.
 */
function densify(pts: readonly StrokePt[], r: readonly number[], step: number): Disc[] {
  const out: Disc[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p1 = pts[i]!;
    out.push({ x: p1.x, y: p1.y, r: r[i]! });
    if (i === n - 1) break;
    const p2 = pts[i + 1]!;
    const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const k = Math.ceil(len / step);
    if (k < 2) continue;
    const p0 = pts[i - 1] ?? { x: 2 * p1.x - p2.x, y: 2 * p1.y - p2.y };
    const p3 = pts[i + 2] ?? { x: 2 * p2.x - p1.x, y: 2 * p2.y - p1.y };
    const knot = (a: Pt, b: Pt): number => Math.max(1e-6, Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y)));
    const t0 = 0;
    const t1 = t0 + knot(p0, p1);
    const t2 = t1 + knot(p1, p2);
    const t3 = t2 + knot(p2, p3);
    const at = (c: "x" | "y", t: number): number => {
      const a1 = lerp(p0[c], p1[c], t0, t1, t);
      const a2 = lerp(p1[c], p2[c], t1, t2, t);
      const a3 = lerp(p2[c], p3[c], t2, t3, t);
      return lerp(lerp(a1, a2, t0, t2, t), lerp(a2, a3, t1, t3, t), t1, t2, t);
    };
    for (let j = 1; j < k; j++) {
      const u = j / k;
      const t = t1 + (t2 - t1) * u;
      out.push({ x: at("x", t), y: at("y", t), r: r[i]! + (r[i + 1]! - r[i]!) * u });
    }
  }
  return out;
}

function circle(c: Disc, steps: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    out.push({ x: c.x + Math.cos(a) * c.r, y: c.y + Math.sin(a) * c.r });
  }
  return out;
}

function arc(c: Disc, from: number, sweep: number, steps: number, out: Pt[]): void {
  for (let i = 1; i < steps; i++) {
    const a = from + (sweep * i) / steps;
    out.push({ x: c.x + Math.cos(a) * c.r, y: c.y + Math.sin(a) * c.r });
  }
}

/** Closed outline polygon in world units, filled with the nonzero rule. A single sample is a dot. */
export function outline(pts: readonly StrokePt[], size: number, taperEnd = true): Pt[] {
  if (pts.length === 0) return [];
  return outlineDiscs(pts, radii(pts, size, taperEnd), size);
}

function outlineDiscs(pts: readonly StrokePt[], r: readonly number[], size: number): Pt[] {
  if (pts.length === 0) return [];
  const discs = densify(pts, r, Math.max(0.25, size * 0.6)).filter(
    (d, i, all) => i === 0 || Math.hypot(d.x - all[i - 1]!.x, d.y - all[i - 1]!.y) > 1e-6,
  );
  if (discs.length === 1) return circle({ ...discs[0]!, r: Math.max(discs[0]!.r, size * 0.2) }, DOT_STEPS);

  const n = discs.length;
  const dirs: Pt[] = [];
  for (let i = 0; i < n - 1; i++) {
    const a = discs[i]!;
    const b = discs[i + 1]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    dirs.push({ x: (b.x - a.x) / len, y: (b.y - a.y) / len });
  }

  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const c = discs[i]!;
    const din = dirs[i - 1] ?? dirs[i]!;
    const dout = dirs[i] ?? dirs[i - 1]!;
    const dot = din.x * dout.x + din.y * dout.y;
    if (dot < SHARP_DOT && i > 0 && i < n - 1) {
      const nIn = { x: -din.y, y: din.x };
      const nOut = { x: -dout.y, y: dout.x };
      const turn = din.x * dout.y - din.y * dout.x;
      const aIn = Math.atan2(nIn.y, nIn.x);
      let sweep = Math.atan2(nOut.y, nOut.x) - aIn;
      while (sweep > Math.PI) sweep -= Math.PI * 2;
      while (sweep < -Math.PI) sweep += Math.PI * 2;
      if (turn < 0) {
        left.push({ x: c.x + nIn.x * c.r, y: c.y + nIn.y * c.r });
        arc(c, aIn, sweep, CAP_STEPS, left);
        left.push({ x: c.x + nOut.x * c.r, y: c.y + nOut.y * c.r });
        right.push({ x: c.x - nIn.x * c.r, y: c.y - nIn.y * c.r }, { x: c.x - nOut.x * c.r, y: c.y - nOut.y * c.r });
      } else {
        right.push({ x: c.x - nIn.x * c.r, y: c.y - nIn.y * c.r });
        arc(c, aIn + Math.PI, sweep, CAP_STEPS, right);
        right.push({ x: c.x - nOut.x * c.r, y: c.y - nOut.y * c.r });
        left.push({ x: c.x + nIn.x * c.r, y: c.y + nIn.y * c.r }, { x: c.x + nOut.x * c.r, y: c.y + nOut.y * c.r });
      }
      continue;
    }
    let tx = din.x + dout.x;
    let ty = din.y + dout.y;
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    const miter = Math.min(MITER_MAX, 1 / Math.max(1e-3, Math.sqrt((1 + dot) / 2)));
    const nx = -ty * c.r * miter;
    const ny = tx * c.r * miter;
    left.push({ x: c.x + nx, y: c.y + ny });
    right.push({ x: c.x - nx, y: c.y - ny });
  }

  const first = discs[0]!;
  const last = discs[n - 1]!;
  const d0 = dirs[0]!;
  const d1 = dirs[n - 2]!;
  const poly: Pt[] = [...left];
  arc(last, Math.atan2(d1.x, -d1.y), -Math.PI, CAP_STEPS, poly);
  for (let i = right.length - 1; i >= 0; i--) poly.push(right[i]!);
  arc(first, Math.atan2(-d0.x, d0.y), -Math.PI, CAP_STEPS, poly);
  return poly;
}

/** Shortest distance from `p` to the stroke's sample polyline, in world units. */
export function distanceToStroke(p: Pt, pts: readonly Pt[]): number {
  if (pts.length === 1) return Math.hypot(p.x - pts[0]!.x, p.y - pts[0]!.y);
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) best = Math.min(best, distanceToSegment(p, pts[i]!, pts[i + 1]!));
  return best;
}

export function distanceToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : clamp01(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2);
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}
