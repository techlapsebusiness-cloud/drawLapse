import assert from "node:assert/strict";
import { test } from "node:test";
import { alignSelection, distributeSelection } from "./align.ts";
import { scene } from "./scene.ts";
import { setSelection } from "./selection.ts";
import type { RectShape } from "./types.ts";

function rect(id: string, x: number, y: number): RectShape {
  return { id, kind: "rect", x, y, w: 40, h: 20, color: "#f0ece4", size: 4, bbox: [x, y, x + 40, y + 20] };
}

test("align left parks every selected box on the leftmost edge", () => {
  scene.shapes = [rect("a", 10, 0), rect("b", 80, 30)];
  scene.strokes = [];
  scene.connectors = [];
  setSelection(["a", "b"]);
  alignSelection("x", "start");
  const a = scene.shapes.find((s) => s.id === "a");
  const b = scene.shapes.find((s) => s.id === "b");
  assert.equal(a && "x" in a ? a.x : null, 10);
  assert.equal(b && "x" in b ? b.x : null, 10);
});

test("distribute spaces three boxes evenly along x", () => {
  scene.shapes = [rect("a", 0, 0), rect("b", 50, 0), rect("c", 200, 0)];
  scene.strokes = [];
  scene.connectors = [];
  setSelection(["a", "b", "c"]);
  distributeSelection("x");
  const xs = scene.shapes.filter((s) => s.kind === "rect").map((s) => s.x);
  assert.equal(xs[0], 0);
  assert.equal(xs[2], 200);
  assert.ok(Math.abs((xs[1] ?? 0) - 100) < 0.5);
});
