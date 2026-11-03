import assert from "node:assert/strict";
import { test } from "node:test";
import { canGroup, canUngroup, groupSelection, ungroupSelection } from "./groups.ts";
import { scene } from "./scene.ts";
import { setSelection } from "./selection.ts";
import type { RectShape } from "./types.ts";

function rect(id: string, x: number): RectShape {
  return { id, kind: "rect", x, y: 0, w: 80, h: 60, color: "#f0ece4", size: 4, bbox: [x, 0, x + 80, 60] };
}

function reset(): void {
  scene.shapes = [rect("a", 0), rect("b", 120), rect("c", 240)];
  scene.strokes = [];
  scene.connectors = [];
  scene.selectedIds = [];
}

test("two selected shapes can group, and ungroup restores them", () => {
  reset();
  setSelection(["a", "b"]);
  assert.equal(canGroup(), true);
  assert.equal(groupSelection(), true);
  const group = scene.shapes[0]?.groupIds?.[0];
  assert.ok(group);
  assert.equal(scene.shapes[1]?.groupIds?.[0], group);
  assert.equal(canUngroup(), true);
  assert.equal(ungroupSelection(), true);
  assert.equal(scene.shapes[0]?.groupIds, undefined);
});

test("a single item cannot group", () => {
  reset();
  setSelection(["a"]);
  assert.equal(canGroup(), false);
  assert.equal(groupSelection(), false);
});
