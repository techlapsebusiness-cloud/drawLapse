import assert from "node:assert/strict";
import test from "node:test";
import { DROP_PX, outline, PEN, pressureFactor, radii, speedFactor, tiltFactor } from "./ink.ts";
import { strokePt } from "./scene.ts";

const UP = Math.PI / 2;

test("the pen constants are the spec's", () => {
  assert.deepEqual(PEN, { thinning: 0.6, taperIn: 6, taperOut: 10, speed: 0.28, tilt: 0.42 });
  assert.equal(DROP_PX, 0.18);
});

test("a single sample is a round dot", () => {
  const poly = outline([strokePt(10, 20, 0.5, 0, UP)], 4);
  assert.ok(poly.length >= 12);
  const d = poly.map((p) => Math.hypot(p.x - 10, p.y - 20));
  for (const r of d) assert.ok(Math.abs(r - d[0]!) < 1e-9 && r > 0);
});

test("two samples make a stroke; there is no minimum point count", () => {
  const poly = outline([strokePt(0, 0, 0.5, 0, UP), strokePt(5, 0, 0.5, 8, UP)], 2);
  assert.ok(poly.length > 4);
});

test("pressure goes through a smoothstep with a floor: zero pressure still draws", () => {
  assert.ok(Math.abs(pressureFactor(0) - (1 - PEN.thinning)) < 1e-12);
  assert.equal(pressureFactor(1), 1);
  let last = -Infinity;
  for (let p = 0; p <= 1.0001; p += 0.05) {
    const f = pressureFactor(p);
    assert.ok(f >= last);
    last = f;
  }
});

test("laying the pencil over widens; speed thins", () => {
  assert.equal(tiltFactor(UP), 1);
  assert.ok(tiltFactor(0.4) > tiltFactor(1.0));
  assert.ok(tiltFactor(1.0) > 1);
  assert.equal(speedFactor(0), 1);
  assert.ok(speedFactor(1) < 1);
  assert.ok(Math.abs(speedFactor(100) - (1 - PEN.speed)) < 1e-12);
});

test("a tilted sample is wider than an upright one at the same pressure and speed", () => {
  const mk = (alt: number) => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => strokePt(i * 4, 0, 0.5, i * 16, alt));
  const mid = 5;
  assert.ok(radii(mk(0.4), 2)[mid]! > radii(mk(UP), 2)[mid]!);
});

test("rendering never rewrites the recorded samples", () => {
  const pts = [];
  for (let i = 0; i < 30; i++) pts.push(strokePt(i * 3 + Math.sin(i) * 2, Math.cos(i * 0.7) * 9, 0.2 + (i % 5) * 0.15, i * 7, 0.6 + i * 0.03));
  const before = JSON.stringify(pts);
  outline(pts, 2.4);
  outline(pts, 2.4, false);
  radii(pts, 2.4);
  assert.equal(JSON.stringify(pts), before);
});
