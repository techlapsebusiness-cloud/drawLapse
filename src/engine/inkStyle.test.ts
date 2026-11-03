import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DASH_GAP,
  DASH_ON,
  DOT_INTERVAL,
  WAVY_AMP,
  ZIGZAG_AMP,
  inkStylePad,
  lineStyleOf,
  polylineArcLength,
  resamplePolyline,
  sliceDashes,
  stampDots,
  styledInkPaths,
} from "./inkStyle.ts";
import type { Point, Stroke } from "./types.ts";

function pt(x: number, y: number, p = 0.5): Point {
  return { x, y, p };
}

function line(n: number, length: number, size = 10): Stroke {
  const points: Point[] = [];
  for (let i = 0; i < n; i++) {
    points.push(pt((i / Math.max(1, n - 1)) * length, 0));
  }
  return {
    id: "s",
    color: "#fff",
    size,
    points,
    bbox: [0, 0, length, 0],
  };
}

test("missing lineStyle reads as solid", () => {
  assert.equal(lineStyleOf({}), "solid");
  assert.equal(lineStyleOf({ lineStyle: "wavy" }), "wavy");
  assert.equal(lineStyleOf({ lineStyle: "nope" }), "solid");
});

test("resample length stays close to the original arc length", () => {
  const points = [pt(0, 0), pt(30, 0), pt(80, 0), pt(100, 0)];
  const sampled = resamplePolyline(points, 4);
  const orig = polylineArcLength(points);
  const next = polylineArcLength(sampled);
  assert.ok(Math.abs(next - orig) < 2, `expected ~${orig}, got ${next}`);
  assert.ok(sampled.length > points.length);
});

test("dashed slices leave gaps and keep some on-length", () => {
  const size = 10;
  const stroke = line(40, 200, size);
  stroke.lineStyle = "dashed";
  const styled = styledInkPaths(stroke);
  assert.equal(styled.kind, "ribbon");
  if (styled.kind !== "ribbon") return;
  assert.ok(styled.polylines.length >= 2);
  const on = styled.polylines.reduce((sum, poly) => sum + polylineArcLength(poly), 0);
  const full = polylineArcLength(stroke.points);
  assert.ok(on > 0 && on < full, `on ${on} vs full ${full}`);
  const sliced = sliceDashes(stroke.points, size * DASH_ON, size * DASH_GAP);
  assert.ok(sliced.length >= 2);
});

test("dotted count scales with length / interval", () => {
  const size = 10;
  const interval = size * DOT_INTERVAL;
  const short = stampDots(line(20, 80, size).points, interval, () => 1);
  const long = stampDots(line(40, 160, size).points, interval, () => 1);
  assert.ok(short.length >= 3);
  assert.ok(long.length > short.length);
  const styled = styledInkPaths({ ...line(30, 100, size), lineStyle: "dotted" });
  assert.equal(styled.kind, "dots");
  if (styled.kind === "dots") assert.ok(styled.dots.length >= 3);
});

test("zigzag and wavy offset near amplitude and pin endpoints", () => {
  const size = 10;
  const base = line(50, 160, size);
  const zig = styledInkPaths({ ...base, lineStyle: "zigzag" });
  const wave = styledInkPaths({ ...base, lineStyle: "wavy" });
  assert.equal(zig.kind, "ribbon");
  assert.equal(wave.kind, "ribbon");
  if (zig.kind !== "ribbon" || wave.kind !== "ribbon") return;
  const z = zig.polylines[0] ?? [];
  const w = wave.polylines[0] ?? [];
  const z0 = z[0];
  const z1 = z[z.length - 1];
  const w0 = w[0];
  const w1 = w[w.length - 1];
  assert.ok(z0 && Math.abs(z0.x) < 0.01 && Math.abs(z0.y) < 0.01);
  assert.ok(z1 && Math.abs(z1.x - 160) < 0.01 && Math.abs(z1.y) < 0.01);
  assert.ok(w0 && Math.abs(w0.y) < 0.01);
  assert.ok(w1 && Math.abs(w1.y) < 0.01);
  const zMax = z.reduce((m, p) => Math.max(m, Math.abs(p.y)), 0);
  const wMax = w.reduce((m, p) => Math.max(m, Math.abs(p.y)), 0);
  assert.ok(zMax > size * ZIGZAG_AMP * 0.7 && zMax < size * ZIGZAG_AMP * 1.15, `zigzag ${zMax}`);
  assert.ok(wMax > size * WAVY_AMP * 0.7 && wMax < size * WAVY_AMP * 1.15, `wavy ${wMax}`);
});

test("pad is only extra for zigzag and wavy", () => {
  assert.equal(inkStylePad("solid", 10), 0);
  assert.equal(inkStylePad("dotted", 10), 0);
  assert.equal(inkStylePad("dashed", 10), 0);
  assert.ok(inkStylePad("zigzag", 10) > 0);
  assert.ok(inkStylePad("wavy", 10) > 0);
});

test("wavy stays near amplitude on a noisy dense polyline", () => {
  const size = 10;
  const points: Point[] = [];
  for (let i = 0; i < 250; i++) {
    points.push(pt(i * 0.8, (i % 2 === 0 ? 1 : -1) * 0.3));
  }
  const stroke: Stroke = {
    id: "s",
    color: "#fff",
    size,
    points,
    bbox: [0, 0, 200, 0],
    lineStyle: "wavy",
  };
  const styled = styledInkPaths(stroke);
  assert.equal(styled.kind, "ribbon");
  if (styled.kind !== "ribbon") return;
  const poly = styled.polylines[0] ?? [];
  const wMax = poly.reduce((m, p) => Math.max(m, Math.abs(p.y)), 0);
  assert.ok(wMax > size * WAVY_AMP * 0.55, `wavy too small ${wMax}`);
  assert.ok(wMax < size * WAVY_AMP * 1.35, `wavy exploded ${wMax}`);
});

test("zigzag stays near amplitude on a noisy dense polyline", () => {
  const size = 10;
  const points: Point[] = [];
  for (let i = 0; i < 250; i++) {
    points.push(pt(i * 0.8, (i % 2 === 0 ? 1 : -1) * 0.3));
  }
  const stroke: Stroke = {
    id: "s",
    color: "#fff",
    size,
    points,
    bbox: [0, 0, 200, 0],
    lineStyle: "zigzag",
  };
  const styled = styledInkPaths(stroke);
  assert.equal(styled.kind, "ribbon");
  if (styled.kind !== "ribbon") return;
  const poly = styled.polylines[0] ?? [];
  const zMax = poly.reduce((m, p) => Math.max(m, Math.abs(p.y)), 0);
  assert.ok(zMax > size * ZIGZAG_AMP * 0.55, `zigzag too small ${zMax}`);
  assert.ok(zMax < size * ZIGZAG_AMP * 1.35, `zigzag exploded ${zMax}`);
});

test("sparse three-point polyline still makes a visible wave", () => {
  const size = 10;
  const stroke: Stroke = {
    id: "s",
    color: "#fff",
    size,
    points: [pt(0, 0), pt(80, 12), pt(160, 0)],
    bbox: [0, 0, 160, 12],
    lineStyle: "wavy",
  };
  const styled = styledInkPaths(stroke);
  assert.equal(styled.kind, "ribbon");
  if (styled.kind !== "ribbon") return;
  const poly = styled.polylines[0] ?? [];
  assert.ok(poly.length > 2, `resampled ${poly.length}`);
  const wMax = poly.reduce((m, p) => Math.max(m, Math.abs(p.y)), 0);
  assert.ok(wMax > size * WAVY_AMP * 0.35, `offset ~0 (${wMax})`);
});
