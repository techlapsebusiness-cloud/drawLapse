import type { StrokePt } from "./scene";

/** The one pen. Widths only; positions are never filtered. */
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

type Pt = { x: number; y: number };
type Disc = { x: number; y: number; r: number };

/** Half-widths per sample. `taperEnd` is false while the stroke is still wet. */
export function radii(pts: readonly StrokePt[], size: number, taperEnd = true): number[] {
  const n = pts.length;
  const out = new Array<number>(n);
  const dist = new Array<number>(n).fill(0);
  for (let i = 1; i < n; i++) dist[i] = dist[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
  const total = dist[n - 1] ?? 0;
  const tin = Math.min((PEN.taperIn * size) / 2, total * TAPER_MAX_SHARE);
  const tout = Math.min((PEN.taperOut * size) / 2, total * TAPER_MAX_SHARE);
  let speed = 0;
  for (let i = 0; i < n; i++) {
    const pt = pts[i]!;
    if (i > 0) {
      const prev = pts[i - 1]!;
      const dt = Math.max(1, pt.t - prev.t);
      const v = Math.hypot(pt.x - prev.x, pt.y - prev.y) / size / dt;
      speed = speed + SPEED_EMA * (v - speed);
    }
    let taper = 1;
    if (tin > 0 && dist[i]! < tin) taper *= TAPER_TIP + (1 - TAPER_TIP) * smoothstep(dist[i]! / tin);
    if (taperEnd && tout > 0 && total - dist[i]! < tout) {
      taper *= TAPER_TIP + (1 - TAPER_TIP) * smoothstep((total - dist[i]!) / tout);
    }
    out[i] = (size / 2) * pressureFactor(pt.p) * speedFactor(speed) * tiltFactor(pt.alt) * taper;
  }
  return out;
}

/**
 * Inserts render-only points on a Catmull-Rom curve through the samples where they are far apart.
 * Every original sample stays exactly where it was drawn.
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
    const p0 = pts[i - 1] ?? p1;
    const p3 = pts[i + 2] ?? p2;
    for (let j = 1; j < k; j++) {
      const t = j / k;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y = 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      out.push({ x, y, r: r[i]! + (r[i + 1]! - r[i]!) * t });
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
  const r = radii(pts, size, taperEnd);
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
