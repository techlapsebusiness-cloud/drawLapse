import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyStroke } from "./recognize.ts";
import type { Point, RectShape, Shape, Stroke } from "./types.ts";

function strokeFrom(points: readonly (readonly [number, number])[]): Stroke {
  const pts: Point[] = points.map(([x, y]) => ({ x, y, p: 0.5 }));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return {
    id: "stroke-under-test",
    color: "#f0ece4",
    size: 4,
    points: pts,
    bbox: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
  };
}

function circlePoints(cx: number, cy: number, r: number, n = 48): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}

function boxPoints(x: number, y: number, w: number, h: number, per = 12): [number, number][] {
  const corners: [number, number][] = [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
    [x, y],
  ];
  const out: [number, number][] = [];
  for (let c = 0; c < corners.length - 1; c++) {
    const a = corners[c]!;
    const b = corners[c + 1]!;
    for (let i = 0; i < per; i++) {
      const t = i / per;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  out.push([x, y]);
  return out;
}

function rectShape(id: string, x: number, y: number, w: number, h: number): RectShape {
  return { id, kind: "rect", x, y, w, h, color: "#f0ece4", size: 4, bbox: [x, y, x + w, y + h] };
}

test("a closed round loop becomes a circle", () => {
  const item = classifyStroke(strokeFrom(circlePoints(0, 0, 60)), []);
  assert.equal(item.bucket, "shapes");
  assert.equal((item.value as Shape).kind, "circle");
});

test("a closed square loop becomes a rect", () => {
  const item = classifyStroke(strokeFrom(boxPoints(0, 0, 120, 110)), []);
  assert.equal(item.bucket, "shapes");
  assert.equal((item.value as Shape).kind, "rect");
});

test("a stroke spanning two shapes becomes a bound connector", () => {
  const from = rectShape("a", 0, 0, 100, 80);
  const to = rectShape("b", 300, 0, 100, 80);
  const item = classifyStroke(
    strokeFrom([
      [50, 40],
      [110, 40],
      [170, 40],
      [230, 40],
      [290, 40],
      [350, 40],
    ]),
    [from, to],
  );
  assert.equal(item.bucket, "connectors");
  if (item.bucket !== "connectors") return;
  assert.equal(item.value.fromId, "a");
  assert.equal(item.value.toId, "b");
  assert.equal(typeof item.value.fromFocus, "number");
  assert.equal(typeof item.value.toFocus, "number");
});

test("an open squiggle stays ink", () => {
  const points: [number, number][] = [];
  for (let i = 0; i < 40; i++) points.push([i * 6, Math.sin(i * 0.8) * 40]);
  const item = classifyStroke(strokeFrom(points), []);
  assert.equal(item.bucket, "strokes");
});

test("a tiny mark stays ink", () => {
  const item = classifyStroke(strokeFrom(circlePoints(0, 0, 4)), []);
  assert.equal(item.bucket, "strokes");
});

test("a stroke with too few samples stays ink", () => {
  const item = classifyStroke(
    strokeFrom([
      [0, 0],
      [40, 40],
      [80, 0],
    ]),
    [],
  );
  assert.equal(item.bucket, "strokes");
});
