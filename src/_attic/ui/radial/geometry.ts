export type Point = { x: number; y: number };
export type Size = { w: number; h: number };
export type Insets = { top: number; right: number; bottom: number; left: number };

export type RingFit = {
  radius: number;
  startDeg: number;
  sweepDeg: number;
  visible: number;
};

export const RING_RADIUS_FULL = 124;
export const RING_RADIUS_MAX = 168;
export const RING_MARGIN = 12;
export const RING_PETAL = 50;
export const PLAY_RADIUS = 66;
export const PUCK_SIZE = 56;
export const MIN_VISIBLE_SLOTS = 5;

const EPS = 1e-6;
const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

export function normDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** 0° is 12 o'clock, clockwise, screen Y-down. */
export function pointOnRing(center: Point, radius: number, deg: number): Point {
  const t = deg * DEG;
  return {
    x: center.x + radius * Math.sin(t),
    y: center.y - radius * Math.cos(t),
  };
}

export function minSpacingDeg(radius: number, petal: number): number {
  if (radius <= EPS) return 360;
  return ((petal + RING_MARGIN) / radius) * RAD;
}

/** Keep the puck fully on-screen. The ring may clip at edges; rotate to reach it. */
export function clampPuckFraction(frac: Point, size: Size, insets: Insets): Point {
  const pad = PUCK_SIZE / 2 + RING_MARGIN;
  const minX = (insets.left + pad) / size.w;
  const maxX = (size.w - insets.right - pad) / size.w;
  const minY = (insets.top + pad) / size.h;
  const maxY = (size.h - insets.bottom - pad) / size.h;
  return {
    x: minX > maxX ? 0.5 : Math.min(maxX, Math.max(minX, frac.x)),
    y: minY > maxY ? 0.5 : Math.min(maxY, Math.max(minY, frac.y)),
  };
}

/** Inner Play sits at 12 o'clock on a full ring, otherwise on the visible arc's inward bisector. */
export function playAngle(fit: RingFit): number {
  if (fit.sweepDeg >= 360 - 1e-3) return 0;
  if (fit.sweepDeg <= EPS) return 0;
  return normDeg(fit.startDeg + fit.sweepDeg / 2);
}

export type SafeRect = { left: number; top: number; right: number; bottom: number };

export function petalSafeRect(viewport: Size, insets: Insets, petal: number): SafeRect {
  const pad = RING_MARGIN + petal / 2;
  return {
    left: insets.left + pad,
    top: insets.top + pad,
    right: viewport.w - insets.right - pad,
    bottom: viewport.h - insets.bottom - pad,
  };
}

function contains(rect: SafeRect, point: Point, slop = EPS): boolean {
  return (
    point.x >= rect.left - slop &&
    point.x <= rect.right + slop &&
    point.y >= rect.top - slop &&
    point.y <= rect.bottom + slop
  );
}

function uniqueDeg(values: number[]): number[] {
  const sorted = values.map(normDeg).sort((a, b) => a - b);
  const out: number[] = [];
  for (const deg of sorted) {
    const prev = out[out.length - 1];
    if (prev === undefined || Math.abs(deg - prev) > 1e-4) out.push(deg);
  }
  if (out.length >= 2) {
    const first = out[0];
    const last = out[out.length - 1];
    if (first !== undefined && last !== undefined && Math.abs(first + 360 - last) < 1e-4) {
      out.pop();
    }
  }
  return out;
}

function verticalHits(cx: number, radius: number, x: number): number[] {
  const k = (x - cx) / radius;
  if (k < -1 || k > 1) return [];
  const a = Math.asin(Math.min(1, Math.max(-1, k))) * RAD;
  return [a, 180 - a];
}

function horizontalHits(cy: number, radius: number, y: number): number[] {
  const k = (cy - y) / radius;
  if (k < -1 || k > 1) return [];
  const a = Math.acos(Math.min(1, Math.max(-1, k))) * RAD;
  return [a, -a];
}

export type Arc = { startDeg: number; sweepDeg: number };

function longestInsideArc(puck: Point, radius: number, rect: SafeRect): Arc {
  if (radius <= EPS || rect.right - rect.left < EPS || rect.bottom - rect.top < EPS) {
    return { startDeg: 0, sweepDeg: 0 };
  }

  const hits = uniqueDeg([
    ...verticalHits(puck.x, radius, rect.left),
    ...verticalHits(puck.x, radius, rect.right),
    ...horizontalHits(puck.y, radius, rect.top),
    ...horizontalHits(puck.y, radius, rect.bottom),
  ]);

  if (hits.length === 0) {
    return contains(rect, pointOnRing(puck, radius, 0))
      ? { startDeg: 0, sweepDeg: 360 }
      : { startDeg: 0, sweepDeg: 0 };
  }

  const ring = [...hits, hits[0]! + 360];
  const inside: Arc[] = [];
  for (let i = 0; i < ring.length - 1; i++) {
    const a = ring[i]!;
    const b = ring[i + 1]!;
    const sweep = b - a;
    if (sweep < 1e-4) continue;
    if (contains(rect, pointOnRing(puck, radius, (a + b) / 2))) {
      inside.push({ startDeg: normDeg(a), sweepDeg: sweep });
    }
  }

  const covered = inside.reduce((sum, arc) => sum + arc.sweepDeg, 0);
  if (covered >= 360 - 1e-3) return { startDeg: 0, sweepDeg: 360 };
  if (inside.length === 0) return { startDeg: 0, sweepDeg: 0 };

  inside.sort((a, b) => {
    const sweep = b.sweepDeg - a.sweepDeg;
    if (Math.abs(sweep) > 1e-4) return sweep;
    const bisectA = Math.abs(normDeg(a.startDeg + a.sweepDeg / 2 + 180) - 180);
    const bisectB = Math.abs(normDeg(b.startDeg + b.sweepDeg / 2 + 180) - 180);
    if (Math.abs(bisectA - bisectB) > 1e-4) return bisectA - bisectB;
    return a.startDeg - b.startDeg;
  });
  return inside[0]!;
}

function slotsThatFit(sweepDeg: number, radius: number, petal: number, slots: number): number {
  if (slots <= 0) return 0;
  if (sweepDeg >= 360 - 1e-3) return slots;
  if (sweepDeg <= EPS) return 0;
  const gap = minSpacingDeg(radius, petal);
  if (gap <= EPS) return slots;
  return Math.min(slots, Math.max(1, Math.floor(sweepDeg / gap + EPS) + 1));
}

function measure(
  puck: Point,
  viewport: Size,
  insets: Insets,
  radius: number,
  slots: number,
  petal: number,
): RingFit {
  const rect = petalSafeRect(viewport, insets, petal);
  const arc = longestInsideArc(puck, radius, rect);
  return {
    radius,
    startDeg: arc.startDeg,
    sweepDeg: arc.sweepDeg,
    visible: slotsThatFit(arc.sweepDeg, radius, petal, slots),
  };
}

/**
 * Fit a tool ring around `puck`. 0° is 12 o'clock, clockwise.
 * Full circle uses r=124. Clipped rings grow up to 168 until at least 5 slots fit.
 */
export function fitRing(
  puck: Point,
  viewport: Size,
  insets: Insets,
  slots: number,
  petal: number,
): RingFit {
  let radius = RING_RADIUS_FULL;
  let fit = measure(puck, viewport, insets, radius, slots, petal);
  if (fit.sweepDeg >= 360 - 1e-3) return fit;

  const need = Math.min(MIN_VISIBLE_SLOTS, Math.max(0, slots));
  while (radius < RING_RADIUS_MAX && fit.visible < need) {
    radius += 1;
    fit = measure(puck, viewport, insets, radius, slots, petal);
  }
  return fit;
}

/** Clockwise angles for the currently visible slots, Play at index 0. */
export function visibleAngles(fit: RingFit, slots: number): number[] {
  const n = fit.sweepDeg >= 360 - 1e-3 ? slots : fit.visible;
  if (n <= 0) return [];
  if (n === 1) return [normDeg(fit.startDeg)];
  const step = fit.sweepDeg >= 360 - 1e-3 ? 360 / slots : fit.sweepDeg / (n - 1);
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(normDeg(fit.startDeg + i * step));
  return out;
}

export function slotSpacingDeg(fit: RingFit, slots: number): number {
  if (fit.sweepDeg >= 360 - 1e-3) return slots > 0 ? 360 / slots : 0;
  if (fit.visible <= 1) return 0;
  return fit.sweepDeg / (fit.visible - 1);
}

export const OPTION_RADIUS = 200;
export const OPTION_SPACING_DEG = 13.5;
export const OPTION_GROUP_GAP_DEG = 24;

export type OptionSlot = { deg: number; group: number; index: number };
export type OptionRail = { startDeg: number; sweepDeg: number };

export function layoutOptionArc(
  groupSizes: number[],
  startDeg: number,
  sweepDeg: number,
): { slots: OptionSlot[]; rails: OptionRail[] } {
  const spans = groupSizes.map((n) => (n <= 1 ? 0 : (n - 1) * OPTION_SPACING_DEG));
  const gaps = Math.max(0, groupSizes.filter((n) => n > 0).length - 1) * OPTION_GROUP_GAP_DEG;
  const total = spans.reduce((sum, s) => sum + s, 0) + gaps;
  const bisector = startDeg + sweepDeg / 2;
  let origin = bisector - total / 2;
  if (sweepDeg < 360 - 1e-3) {
    if (origin < startDeg) origin = startDeg;
    if (origin + total > startDeg + sweepDeg) origin = startDeg + sweepDeg - total;
  }
  const slots: OptionSlot[] = [];
  const rails: OptionRail[] = [];
  let cursor = origin;
  groupSizes.forEach((size, group) => {
    if (size <= 0) return;
    const span = size <= 1 ? 0 : (size - 1) * OPTION_SPACING_DEG;
    rails.push({ startDeg: normDeg(cursor), sweepDeg: span });
    for (let index = 0; index < size; index++) {
      slots.push({ deg: normDeg(cursor + index * OPTION_SPACING_DEG), group, index });
    }
    cursor += span + OPTION_GROUP_GAP_DEG;
  });
  return { slots, rails };
}
