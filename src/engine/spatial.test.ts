import assert from "node:assert/strict";
import { test } from "node:test";
import { spatialAt, spatialInsertBox, spatialQuery, spatialRebuild } from "./spatial.ts";
import { hitTestShapes } from "./hit.ts";
import { scene } from "./scene.ts";
import type { RectShape } from "./types.ts";

function rect(id: string, x: number, y: number): RectShape {
  return { id, kind: "rect", x, y, w: 40, h: 40, color: "#f0ece4", size: 4, bbox: [x, y, x + 40, y + 40] };
}

test("spatial query matches a brute-force bbox filter", () => {
  scene.shapes = [rect("a", 0, 0), rect("b", 400, 400), rect("c", 20, 20)];
  scene.strokes = [];
  scene.connectors = [];
  spatialRebuild();
  const view: [number, number, number, number] = [-10, -10, 80, 80];
  const ids = spatialQuery(view);
  const brute = scene.shapes.filter((s) => s.bbox[2] >= view[0] && s.bbox[0] <= view[2] && s.bbox[3] >= view[1] && s.bbox[1] <= view[3]);
  assert.equal(ids.size, brute.length);
  for (const shape of brute) assert.ok(ids.has(shape.id));
});

test("a committed stroke joins the index without a rebuild", () => {
  scene.shapes = [];
  scene.strokes = [];
  scene.connectors = [];
  spatialRebuild();
  spatialInsertBox("stroke-new", [100, 100, 140, 108]);
  const ids = spatialAt(120, 104, 4);
  assert.ok(ids.has("stroke-new"));
});

test("a point query returns the same top-most shape as linear hit testing", () => {
  scene.shapes = [rect("a", 0, 0), rect("b", 10, 10)];
  scene.strokes = [];
  scene.connectors = [];
  spatialRebuild();
  const ids = spatialAt(15, 15, 8);
  const linear = hitTestShapes(scene.shapes, 15, 15);
  const hit = linear >= 0 ? scene.shapes[linear] : null;
  assert.ok(hit && ids.has(hit.id));
});
