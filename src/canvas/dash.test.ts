import assert from "node:assert/strict";
import test from "node:test";
import { MARK_FLOOR, PATTERNS, resample, resampleStep, strokeMarks, type Mark } from "./ink.ts";
import { strokePt, type StrokePt } from "./scene.ts";

const UP = Math.PI / 2;

function line(len: number, n: number, p: (u: number) => number = () => 0.5): StrokePt[] {
  return Array.from({ length: n + 1 }, (_, i) => strokePt((len * i) / n, 0, p(i / n), i * 16, UP));
}

/** A half circle of radius `rad`, sampled unevenly with sub-pixel jitter, like a fast Pencil curve. */
function jitteryArc(rad: number, n: number): StrokePt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = Math.min(1, Math.max(0, (i + 0.4 * Math.sin(i * 7.3)) / n));
    const a = Math.PI * u;
    const j = 0.15 * Math.sin(i * 13.1);
    return strokePt(Math.cos(a) * (rad + j), Math.sin(a) * (rad + j), 0.5, i * 4, UP);
  });
}

type Dot = Extract<Mark, { kind: "dot" }>;
type Dash = Extract<Mark, { kind: "dash" }>;
const dots = (m: Mark[]): Dot[] => m.filter((x): x is Dot => x.kind === "dot");
const dashes = (m: Mark[]): Dash[] => m.filter((x): x is Dash => x.kind === "dash");
const pathLen = (pts: readonly { x: number; y: number }[]): number => {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
  return l;
};

test("the patterns are the spec's, in multiples of nominal width", () => {
  assert.equal(PATTERNS.solid, null);
  assert.deepEqual(PATTERNS.dash, [{ on: 4, off: 3 }]);
  assert.deepEqual(PATTERNS.dot, [{ on: 0, off: 2.4 }]);
  assert.deepEqual(PATTERNS.dashdot, [
    { on: 4, off: 2 },
    { on: 0, off: 2 },
  ]);
  assert.equal(MARK_FLOOR, 0.55);
});

test("solid strokes have no marks", () => {
  assert.deepEqual(strokeMarks(line(100, 10), 3, "solid"), []);
});

test("resampling walks the path at uniform arc length, interpolating radius", () => {
  const { pts, d } = resample(
    [
      { x: 0, y: 0, r: 1 },
      { x: 0.2, y: 0, r: 1 },
      { x: 10, y: 0, r: 3 },
    ],
    0.75,
  );
  for (let i = 1; i < d.length - 1; i++) assert.ok(Math.abs(d[i]! - d[i - 1]! - 0.75) < 1e-9);
  assert.equal(d[d.length - 1], 10);
  for (const p of pts.slice(1)) assert.ok(Math.abs(p.r - (1 + (2 * (p.x - 0.2)) / 9.8)) < 1e-9);
});

test("dots: discs at a fixed rhythm from the nominal width, at 1.5 and at 18", () => {
  for (const size of [1.5, 18]) {
    const m = strokeMarks(line(400, 50, () => 0), size, "dot");
    assert.equal(dashes(m).length, 0);
    assert.equal(m.length, Math.floor(400 / (2.4 * size)) + 1);
    for (const c of dots(m)) assert.ok(c.w >= size * MARK_FLOOR - 1e-9);
    m.slice(1).forEach((c, i) => {
      const gap = (c as Dot).x - (m[i] as Dot).x;
      assert.ok(Math.abs(gap - 2.4 * size) <= resampleStep(size) + 1e-6, `gap ${gap} at ${size}`);
    });
  }
});

test("rhythm ignores pressure: every dot is the nominal width, spacing unchanged", () => {
  const m = dots(strokeMarks(line(300, 60, (u) => (u < 0.5 ? 1 : 0.05)), 4, "dot"));
  const gaps = m.slice(1).map((c, i) => c.x - m[i]!.x);
  for (const gap of gaps) assert.ok(Math.abs(gap - 9.6) <= 9.6 * 0.05, `gap ${gap}`);
  for (const c of m) assert.ok(Math.abs(c.w - 4) < 1e-9);
});

test("a fast flick keeps even dot spacing to the very end", () => {
  const pts = [0, 1, 3, 30, 80, 140, 190, 200].map((x, i) => strokePt(x, 0, 0.5, i * 4, UP));
  const m = dots(strokeMarks(pts, 3, "dot"));
  assert.ok(m.length > 20);
  m.slice(1).forEach((c, i) => assert.ok(Math.abs(c.x - m[i]!.x - 7.2) <= 7.2 * 0.05, `gap ${c.x - m[i]!.x}`));
});

test("dashes on a straight line are the same length and evenly spaced", () => {
  const size = 3;
  const m = dashes(strokeMarks(line(300, 40), size, "dash"));
  assert.ok(m.length > 10);
  for (const dash of m.slice(0, -1)) assert.ok(Math.abs(pathLen(dash.pts) - 4 * size) <= 4 * size * 0.05);
  m.slice(1).forEach((dash, i) => {
    assert.ok(Math.abs(dash.pts[0]!.x - m[i]!.pts[0]!.x - 7 * size) <= 7 * size * 0.05);
  });
});

test("dashes bend with a tight jittery curve and keep their length", () => {
  const size = 2;
  const m = dashes(strokeMarks(jitteryArc(60, 260), size, "dash")).slice(0, -1);
  assert.ok(m.length >= 10);
  for (const dash of m) {
    assert.ok(dash.pts.length > 3, "a dash is a polyline along the path, not a segment");
    assert.ok(Math.abs(pathLen(dash.pts) - 4 * size) <= 4 * size * 0.05, `dash ${pathLen(dash.pts)}`);
  }
});

test("a dash on a clean arc bows with it like the arc itself", () => {
  const rad = 60;
  const pts = Array.from({ length: 121 }, (_, i) => strokePt(Math.cos((Math.PI * i) / 120) * rad, Math.sin((Math.PI * i) / 120) * rad, 0.5, i * 4, UP));
  for (const dash of dashes(strokeMarks(pts, 2, "dash")).slice(0, -1)) {
    const a = dash.pts[0]!;
    const b = dash.pts[dash.pts.length - 1]!;
    const mid = dash.pts[dash.pts.length >> 1]!;
    const chord = Math.hypot(b.x - a.x, b.y - a.y);
    const sag = Math.abs((b.x - a.x) * (a.y - mid.y) - (a.x - mid.x) * (b.y - a.y)) / chord;
    assert.ok(Math.abs(sag - (chord * chord) / (8 * rad)) < 0.02, `sagitta ${sag}`);
  }
});

test("pattern marks stay at the nominal width; pressure does not step them", () => {
  const pts = line(200, 50, (u) => u);
  const size = 4;
  for (const m of strokeMarks(pts, size, "dash")) assert.ok(Math.abs(m.w - size) < 1e-9);
  const heavy = dashes(strokeMarks(line(400, 80, () => 1), size, "dash")).map((d) => d.w);
  const light = dashes(strokeMarks(line(400, 80, () => 0.1), size, "dash")).map((d) => d.w);
  assert.equal(heavy[3], light[3]);
});

test("dash-dot is bar, dot, bar, dot", () => {
  const kinds = strokeMarks(line(400, 80), 3, "dashdot").map((x) => x.kind);
  assert.equal(kinds[0], "dash");
  for (let i = 1; i < kinds.length; i++) assert.notEqual(kinds[i], kinds[i - 1]);
});

test("pattern marks are the nominal width, not the solid stroke's profile", () => {
  const pts = line(200, 50, (u) => u);
  const size = 4;
  for (const m of strokeMarks(pts, size, "dash")) assert.ok(Math.abs(m.w - size) < 1e-9);
});

/** 240 samples over one second, ±0.9 of lateral tremor and swinging pressure, like a slow Pencil line. */
function pencilLine(len: number, n = 240): StrokePt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n;
    const y = 0.9 * Math.sin(i * 2.3) + 0.35 * Math.sin(i * 5.7);
    return strokePt(len * u, y, (i % 9) / 8, i * (1000 / n), 0.35 + 0.4 * Math.sin(i * 0.5));
  });
}

test("a dense shaky pencil line dots like the straight line under it", () => {
  const size = 3;
  const gap = 2.4 * size;
  const clean = dots(strokeMarks(line(300, 40, () => 0.5), size, "dot"));
  const shaky = dots(strokeMarks(pencilLine(300), size, "dot"));
  assert.equal(shaky.length, clean.length);
  shaky.forEach((c) => {
    assert.ok(Math.abs(c.w - size) < 1e-9);
    assert.ok(Math.abs(c.y) < 0.35, `y ${c.y}`);
  });
  shaky.slice(1).forEach((c, i) => assert.ok(Math.abs(c.x - shaky[i]!.x - gap) <= gap * 0.05, `gap ${c.x - shaky[i]!.x}`));
});

test("a dense shaky pencil line keeps dash length and gap within 5%", () => {
  const size = 3;
  const on = 4 * size;
  const pitch = 7 * size;
  const m = dashes(strokeMarks(pencilLine(300), size, "dash"));
  assert.ok(m.length > 8);
  for (const dash of m.slice(0, -1)) {
    assert.ok(Math.abs(pathLen(dash.pts) - on) <= on * 0.05, `len ${pathLen(dash.pts)}`);
    assert.ok(Math.abs(dash.w - size) < 1e-9);
    for (const p of dash.pts) assert.ok(Math.abs(p.y) < 0.45);
  }
  m.slice(1, -1).forEach((dash, i) => {
    const step = dash.pts[0]!.x - m[i]!.pts[0]!.x;
    assert.ok(Math.abs(step - pitch) <= pitch * 0.05, `pitch ${step}`);
  });
});

test("the same pencil samples always produce the same marks", () => {
  const pts = pencilLine(180, 180);
  assert.deepEqual(strokeMarks(pts, 3, "dashdot"), strokeMarks(pts, 3, "dashdot"));
});

test("stored samples are not rewritten when a pattern is built", () => {
  const pts = pencilLine(80, 40);
  const before = JSON.stringify(pts);
  strokeMarks(pts, 3, "dot");
  strokeMarks(pts, 3, "dash");
  assert.equal(JSON.stringify(pts), before);
});

test("redraw gives identical marks, and a longer wet stroke never moves earlier ones", () => {
  const full = line(300, 60);
  assert.deepEqual(strokeMarks(full, 3, "dashdot"), strokeMarks(full, 3, "dashdot"));
  const wet = strokeMarks(full.slice(0, 40), 3, "dot", false);
  const done = strokeMarks(full, 3, "dot", false);
  for (let i = 0; i < wet.length - 3; i++) assert.equal((wet[i] as Dot).x, (done[i] as Dot).x);
});

test("a tap with a patterned pen is one dot", () => {
  const m = strokeMarks([strokePt(5, 5, 0.5, 0, UP)], 3, "dash");
  assert.equal(m.length, 1);
  assert.equal(m[0]!.kind, "dot");
});

test("the pattern is in multiples of nominal width; zoom never enters it", () => {
  const k = 4;
  const a = dots(strokeMarks(line(150, 30), 2, "dot"));
  const b = dots(strokeMarks(line(150, 30).map((q) => strokePt(q.x * k, q.y * k, q.p, q.t, q.alt)), 2 * k, "dot"));
  assert.equal(a.length, b.length);
  const tol = (resampleStep(2) * k + resampleStep(2 * k)) / 2 + 1e-6;
  a.forEach((c, i) => assert.ok(Math.abs(c.x * k - b[i]!.x) <= tol));
});
