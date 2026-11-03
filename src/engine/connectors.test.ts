import assert from "node:assert/strict";
import { test } from "node:test";
import { connectorEnds } from "./connectors.ts";
import { resolveBindEnd } from "./recognize.ts";
import { scene } from "./scene.ts";
import { translateShape } from "./shapes.ts";
import type { Connector, RectShape } from "./types.ts";

function rectShape(id: string, x: number, y: number, w = 100, h = 80): RectShape {
  return { id, kind: "rect", x, y, w, h, color: "#f0ece4", size: 4, bbox: [x, y, x + w, y + h] };
}

function resetScene(shapes: RectShape[], connectors: Connector[]): void {
  scene.shapes = [...shapes];
  scene.connectors = [...connectors];
  scene.strokes = [];
}

test("resolveBindEnd finds the shape under a point and reports an anchor on it", () => {
  const a = rectShape("a", 0, 0);
  resetScene([a], []);
  const hit = resolveBindEnd(scene.shapes, 50, 40);
  assert.ok(hit, "expected a bind candidate inside the rect");
  assert.equal(hit.id, "a");
  assert.ok(hit.point.x >= 0 && hit.point.x <= 100);
  assert.ok(hit.point.y >= 0 && hit.point.y <= 80);
});

test("resolveBindEnd honours the excluded id so an arrow cannot bind to itself", () => {
  const a = rectShape("a", 0, 0);
  resetScene([a], []);
  assert.equal(resolveBindEnd(scene.shapes, 50, 40, "a"), null);
});

test("a bound connector re-resolves its endpoints when a shape moves", () => {
  const a = rectShape("a", 0, 0);
  const b = rectShape("b", 400, 0);
  const connector: Connector = { id: "c", fromId: "a", toId: "b", color: "#f0ece4", size: 4 };
  resetScene([a, b], [connector]);

  const before = connectorEnds(connector);
  assert.ok(before);

  translateShape(b, 0, 600);
  const after = connectorEnds(connector);
  assert.ok(after);

  assert.notDeepEqual(before.end, after.end, "bound end should follow the shape");
  assert.ok(after.end.y > before.end.y, "end should track the shape downward");
  assert.notDeepEqual(before.start, after.start, "line-of-sight start anchor should re-aim");
});

test("an unbound connector keeps its literal endpoints when shapes move", () => {
  const a = rectShape("a", 0, 0);
  const connector: Connector = {
    id: "c",
    start: { x: 10, y: 10 },
    end: { x: 200, y: 200 },
    color: "#f0ece4",
    size: 4,
  };
  resetScene([a], [connector]);

  const before = connectorEnds(connector);
  translateShape(a, 500, 500);
  const after = connectorEnds(connector);

  assert.deepEqual(before, after);
});

test("a connector bound to a deleted shape resolves to null rather than drawing wrong", () => {
  const connector: Connector = { id: "c", fromId: "gone", toId: "b", color: "#f0ece4", size: 4 };
  resetScene([rectShape("b", 400, 0)], [connector]);
  assert.equal(connectorEnds(connector), null);
});
