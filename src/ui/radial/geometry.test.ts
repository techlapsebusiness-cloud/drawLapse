import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PLAY_RADIUS,
  PUCK_SIZE,
  RING_MARGIN,
  RING_RADIUS_FULL,
  RING_RADIUS_MAX,
  clampPuckFraction,
  fitRing,
  layoutOptionArc,
  minSpacingDeg,
  petalSafeRect,
  playAngle,
  pointOnRing,
  slotSpacingDeg,
  visibleAngles,
  type Insets,
  type Point,
  type Size,
} from "./geometry.ts";

const SLOTS = 12;
const PETAL = 50;
const NONE: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
const IPHONE: Insets = { top: 47, right: 0, bottom: 34, left: 0 };

function pad(): number {
  return RING_MARGIN + PETAL / 2;
}

function nearEdge(viewport: Size, insets: Insets, edge: "left" | "right" | "top" | "bottom"): Point {
  const rect = petalSafeRect(viewport, insets, PETAL);
  const cx = (rect.left + rect.right) / 2;
  const cy = (rect.top + rect.bottom) / 2;
  switch (edge) {
    case "left":
      return { x: rect.left, y: cy };
    case "right":
      return { x: rect.right, y: cy };
    case "top":
      return { x: cx, y: rect.top };
    case "bottom":
      return { x: cx, y: rect.bottom };
  }
}

function corner(viewport: Size, insets: Insets, which: "tl" | "tr" | "bl" | "br"): Point {
  const rect = petalSafeRect(viewport, insets, PETAL);
  switch (which) {
    case "tl":
      return { x: rect.left, y: rect.top };
    case "tr":
      return { x: rect.right, y: rect.top };
    case "bl":
      return { x: rect.left, y: rect.bottom };
    case "br":
      return { x: rect.right, y: rect.bottom };
  }
}

function assertInside(
  puck: Point,
  viewport: Size,
  insets: Insets,
  fit: ReturnType<typeof fitRing>,
  label: string,
): void {
  const rect = petalSafeRect(viewport, insets, PETAL);
  const angles = visibleAngles(fit, SLOTS);
  assert.equal(angles.length, fit.sweepDeg >= 359.999 ? SLOTS : fit.visible, `${label}: angle count`);
  for (const deg of angles) {
    const p = pointOnRing(puck, fit.radius, deg);
    assert.ok(
      p.x >= rect.left - 1e-4 &&
        p.x <= rect.right + 1e-4 &&
        p.y >= rect.top - 1e-4 &&
        p.y <= rect.bottom + 1e-4,
      `${label}: slot ${deg.toFixed(2)}° at (${p.x.toFixed(2)}, ${p.y.toFixed(2)}) outside ${JSON.stringify(rect)}`,
    );
  }
}

function assertSpacing(fit: ReturnType<typeof fitRing>, label: string): void {
  const min = minSpacingDeg(fit.radius, PETAL);
  const spacing = slotSpacingDeg(fit, SLOTS);
  if (fit.visible <= 1 && fit.sweepDeg < 359.999) return;
  assert.ok(
    spacing + 1e-4 >= min,
    `${label}: spacing ${spacing.toFixed(3)}° < min ${min.toFixed(3)}° at r=${fit.radius}`,
  );
}

test("full ring: centred puck on a square viewport", () => {
  const viewport = { w: 800, h: 800 };
  const puck = { x: 400, y: 400 };
  const fit = fitRing(puck, viewport, NONE, SLOTS, PETAL);
  assert.equal(fit.radius, RING_RADIUS_FULL);
  assert.equal(fit.sweepDeg, 360);
  assert.equal(fit.startDeg, 0);
  assert.equal(fit.visible, SLOTS);
  assert.equal(visibleAngles(fit, SLOTS)[0], 0);
  assertInside(puck, viewport, NONE, fit, "full");
  assertSpacing(fit, "full");
});

test("full ring: landscape tablet, puck centred", () => {
  const viewport = { w: 1180, h: 820 };
  const puck = { x: 590, y: 410 };
  const fit = fitRing(puck, viewport, NONE, SLOTS, PETAL);
  assert.equal(fit.radius, RING_RADIUS_FULL);
  assert.equal(fit.sweepDeg, 360);
  assert.equal(fit.visible, SLOTS);
  assertInside(puck, viewport, NONE, fit, "tablet-full");
});

test("half-ring at left edge", () => {
  const viewport = { w: 800, h: 800 };
  const puck = nearEdge(viewport, NONE, "left");
  const fit = fitRing(puck, viewport, NONE, SLOTS, PETAL);
  assert.ok(fit.sweepDeg < 360);
  assert.ok(Math.abs(fit.sweepDeg - 180) < 1);
  assert.ok(Math.abs(fit.startDeg - 0) < 1, `start ${fit.startDeg}`);
  assert.ok(fit.visible >= 5);
  assert.ok(fit.radius >= RING_RADIUS_FULL);
  assert.ok(fit.radius <= RING_RADIUS_MAX);
  assertInside(puck, viewport, NONE, fit, "left");
  assertSpacing(fit, "left");
});

test("half-ring at right edge", () => {
  const viewport = { w: 800, h: 800 };
  const puck = nearEdge(viewport, NONE, "right");
  const fit = fitRing(puck, viewport, NONE, SLOTS, PETAL);
  assert.ok(Math.abs(fit.sweepDeg - 180) < 1);
  assert.ok(Math.abs(fit.startDeg - 180) < 1, `start ${fit.startDeg}`);
  assert.ok(fit.visible >= 5);
  assertInside(puck, viewport, NONE, fit, "right");
  assertSpacing(fit, "right");
});

test("half-ring at bottom edge", () => {
  const viewport = { w: 800, h: 800 };
  const puck = nearEdge(viewport, NONE, "bottom");
  const fit = fitRing(puck, viewport, NONE, SLOTS, PETAL);
  assert.ok(Math.abs(fit.sweepDeg - 180) < 1);
  assert.ok(Math.abs(fit.startDeg - 270) < 1, `start ${fit.startDeg}`);
  assert.ok(fit.visible >= 5);
  assertInside(puck, viewport, NONE, fit, "bottom");
  assertSpacing(fit, "bottom");
});

test("half-ring at top edge", () => {
  const viewport = { w: 800, h: 800 };
  const puck = nearEdge(viewport, NONE, "top");
  const fit = fitRing(puck, viewport, NONE, SLOTS, PETAL);
  assert.ok(Math.abs(fit.sweepDeg - 180) < 1);
  assert.ok(Math.abs(fit.startDeg - 90) < 1, `start ${fit.startDeg}`);
  assert.ok(fit.visible >= 5);
  assertInside(puck, viewport, NONE, fit, "top");
  assertSpacing(fit, "top");
});

test("quarter at top-left corner grows radius to fit 5 slots", () => {
  const viewport = { w: 800, h: 800 };
  const puck = corner(viewport, NONE, "tl");
  const fit = fitRing(puck, viewport, NONE, SLOTS, PETAL);
  assert.ok(Math.abs(fit.sweepDeg - 90) < 1, `sweep ${fit.sweepDeg}`);
  assert.ok(Math.abs(fit.startDeg - 90) < 1, `start ${fit.startDeg}`);
  assert.equal(fit.visible, 5);
  assert.ok(fit.radius > RING_RADIUS_FULL);
  assert.ok(fit.radius <= RING_RADIUS_MAX);
  assertInside(puck, viewport, NONE, fit, "tl");
  assertSpacing(fit, "tl");
});

test("quarter at each remaining corner stays on-screen", () => {
  const viewport = { w: 800, h: 800 };
  for (const which of ["tr", "bl", "br"] as const) {
    const puck = corner(viewport, NONE, which);
    const fit = fitRing(puck, viewport, NONE, SLOTS, PETAL);
    assert.ok(Math.abs(fit.sweepDeg - 90) < 1, `${which} sweep ${fit.sweepDeg}`);
    assert.equal(fit.visible, 5, which);
    assertInside(puck, viewport, NONE, fit, which);
    assertSpacing(fit, which);
  }
});

test("safe-area insets shrink the available rect and still keep slots inside", () => {
  const viewport = { w: 390, h: 844 };
  const puck = { x: 195, y: 422 };
  const fit = fitRing(puck, viewport, IPHONE, SLOTS, PETAL);
  assert.equal(fit.radius, RING_RADIUS_FULL);
  assert.equal(fit.sweepDeg, 360);
  assertInside(puck, viewport, IPHONE, fit, "insets-centre");
});

test("top edge with status-bar inset", () => {
  const viewport = { w: 390, h: 844 };
  const puck = nearEdge(viewport, IPHONE, "top");
  const fit = fitRing(puck, viewport, IPHONE, SLOTS, PETAL);
  assert.ok(fit.sweepDeg < 360);
  assert.ok(fit.visible >= 5);
  assertInside(puck, viewport, IPHONE, fit, "insets-top");
  assertSpacing(fit, "insets-top");
  const rect = petalSafeRect(viewport, IPHONE, PETAL);
  assert.equal(rect.top, IPHONE.top + pad());
});

test("bottom edge with home-indicator inset", () => {
  const viewport = { w: 390, h: 844 };
  const puck = nearEdge(viewport, IPHONE, "bottom");
  const fit = fitRing(puck, viewport, IPHONE, SLOTS, PETAL);
  assert.ok(Math.abs(fit.sweepDeg - 180) < 1);
  assertInside(puck, viewport, IPHONE, fit, "insets-bottom");
  assertSpacing(fit, "insets-bottom");
});

test("corner with insets still fits five slots inside the padded rect", () => {
  const viewport = { w: 390, h: 844 };
  const puck = corner(viewport, IPHONE, "bl");
  const fit = fitRing(puck, viewport, IPHONE, SLOTS, PETAL);
  assert.ok(Math.abs(fit.sweepDeg - 90) < 1);
  assert.equal(fit.visible, 5);
  assertInside(puck, viewport, IPHONE, fit, "insets-bl");
  assertSpacing(fit, "insets-bl");
});

test("visible slots never drop below petal+12 arc spacing", () => {
  const viewport = { w: 1024, h: 768 };
  const insets = NONE;
  const samples: Point[] = [
    { x: 512, y: 384 },
    nearEdge(viewport, insets, "left"),
    nearEdge(viewport, insets, "right"),
    nearEdge(viewport, insets, "top"),
    nearEdge(viewport, insets, "bottom"),
    corner(viewport, insets, "tl"),
    corner(viewport, insets, "tr"),
    corner(viewport, insets, "bl"),
    corner(viewport, insets, "br"),
    { x: 120, y: 200 },
    { x: 900, y: 700 },
  ];
  for (const puck of samples) {
    const fit = fitRing(puck, viewport, insets, SLOTS, PETAL);
    assertInside(puck, viewport, insets, fit, `scan ${puck.x},${puck.y}`);
    assertSpacing(fit, `scan ${puck.x},${puck.y}`);
    assert.ok(fit.radius >= RING_RADIUS_FULL && fit.radius <= RING_RADIUS_MAX);
  }
});

test("puck clamp lets the widget sit in every corner", () => {
  const viewport = { w: 390, h: 844 };
  const pad = PUCK_SIZE / 2 + RING_MARGIN;
  const corners = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
  ];
  for (const want of corners) {
    const next = clampPuckFraction(want, viewport, NONE);
    const px = next.x * viewport.w;
    const py = next.y * viewport.h;
    assert.ok(px >= pad - 1e-4 && px <= viewport.w - pad + 1e-4, `x ${px}`);
    assert.ok(py >= pad - 1e-4 && py <= viewport.h - pad + 1e-4, `y ${py}`);
    assert.ok(Math.abs(px - (want.x === 0 ? pad : viewport.w - pad)) < 1e-4, `corner x ${px}`);
    assert.ok(Math.abs(py - (want.y === 0 ? pad : viewport.h - pad)) < 1e-4, `corner y ${py}`);
  }
});

test("Play parks on the inward bisector when the puck is in a corner", () => {
  const viewport = { w: 800, h: 800 };
  const puck = corner(viewport, NONE, "tr");
  const fit = fitRing(puck, viewport, NONE, SLOTS, PETAL);
  const deg = playAngle(fit);
  assert.ok(Math.abs(deg - 225) < 2, `play ${deg}`);
  const pos = pointOnRing(puck, PLAY_RADIUS, deg);
  const rect = petalSafeRect(viewport, NONE, PETAL);
  assert.ok(pos.x >= rect.left - 1e-4 && pos.x <= rect.right + 1e-4);
  assert.ok(pos.y >= rect.top - 1e-4 && pos.y <= rect.bottom + 1e-4);
});

test("outer option chips rotate by their own startDeg, independent of the tool ring", () => {
  const sizes = [6, 6];
  const a = layoutOptionArc(sizes, 0, 360);
  const b = layoutOptionArc(sizes, 30, 360);
  assert.equal(a.slots.length, b.slots.length);
  const delta = (((b.slots[0]!.deg - a.slots[0]!.deg) % 360) + 360) % 360;
  assert.ok(Math.abs(delta - 30) < 1e-3, `delta ${delta}`);
});
