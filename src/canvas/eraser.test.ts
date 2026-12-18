import assert from "node:assert/strict";
import test from "node:test";
import { worldPt } from "./coords.ts";
import { ERASER_PX, hitsAlong, strokeHit, topmostHit } from "./eraser.ts";
import { strokePt, type Stroke } from "./scene.ts";

function line(id: string, y: number, size = 2): Stroke {
  const pts = [];
  for (let x = 0; x <= 100; x += 10) pts.push(strokePt(x, y, 0.5, x, Math.PI / 2));
  return { type: "stroke", id, pts, color: "#f0ece4", size, style: "solid", opacity: 1, t0: 0, t1: 100 };
}

test("eraser hit at 100%: on the line hits, 1px off hits, 20px off misses", () => {
  const s = line("a", 50);
  const r = ERASER_PX / 1;
  assert.equal(strokeHit(s, worldPt(50, 50), r), true);
  assert.equal(strokeHit(s, worldPt(50, 51), r), true);
  assert.equal(strokeHit(s, worldPt(50, 70), r), false);
});

test("eraser reach is screen px: at 400% the same 20 screen px still misses, 1 screen px still hits", () => {
  const s = line("a", 50);
  const zoom = 4;
  const r = ERASER_PX / zoom;
  assert.equal(strokeHit(s, worldPt(50, 50 + 1 / zoom), r), true);
  assert.equal(strokeHit(s, worldPt(50, 50 + 20 / zoom), r), false);
});

test("a single-point stroke is erasable", () => {
  const dot: Stroke = { type: "stroke", id: "d", pts: [strokePt(10, 10, 0.5, 0, Math.PI / 2)], color: "#fff", size: 2, style: "solid", opacity: 1, t0: 0, t1: 0 };
  assert.equal(strokeHit(dot, worldPt(12, 10), ERASER_PX), true);
  assert.equal(strokeHit(dot, worldPt(40, 10), ERASER_PX), false);
});

test("a fast swipe between two samples still catches every stroke it crosses", () => {
  const strokes = [line("a", 0), line("b", 100), line("c", 200), line("far", 1000)];
  const hits = hitsAlong(strokes, worldPt(50, -50), worldPt(50, 250), ERASER_PX, new Set());
  assert.deepEqual(
    hits.map((s) => s.id),
    ["a", "b", "c"],
  );
});

test("erasing is whole-stroke: hit strokes come back untouched, already-hit strokes are skipped", () => {
  const a = line("a", 0);
  const before = JSON.stringify(a);
  const hits = hitsAlong([a], worldPt(50, -5), worldPt(50, 5), ERASER_PX, new Set());
  assert.equal(hits[0], a);
  assert.equal(JSON.stringify(a), before);
  assert.deepEqual(hitsAlong([a], worldPt(50, -5), worldPt(50, 5), ERASER_PX, new Set([a])), []);
});

test("topmostHit prefers the stroke drawn last", () => {
  const under = line("under", 0);
  const over = line("over", 0);
  assert.equal(topmostHit([under, over], worldPt(50, 0), ERASER_PX)?.id, "over");
});
