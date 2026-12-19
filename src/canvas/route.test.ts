import assert from "node:assert/strict";
import test from "node:test";
import { NODE_H, NODE_W, type Node } from "./scene.ts";
import { STUB, pathMidpoint, portOnNode, routeNodes } from "./route.ts";

function node(id: string, x: number, y: number): Node {
  return { type: "node", id, x, y, kind: "basic", icon: null, title: id, detail: "" };
}

test("a wire on one row leaves each side by 14 and runs straight across the gap", () => {
  const points = routeNodes(node("a", 80, 80), node("b", 360, 80));
  assert.deepEqual(points, [
    { x: 80 + NODE_W, y: 80 + NODE_H / 2 },
    { x: 80 + NODE_W + STUB, y: 80 + NODE_H / 2 },
    { x: 360 - STUB, y: 80 + NODE_H / 2 },
    { x: 360, y: 80 + NODE_H / 2 },
  ]);
  assert.deepEqual(pathMidpoint(points), { x: (80 + NODE_W + 360) / 2, y: 80 + NODE_H / 2 });
});

test("an offset row jogs vertically beside the stubs", () => {
  const points = routeNodes(node("a", 0, 0), node("b", 300, 40));
  assert.deepEqual(points, [
    { x: NODE_W, y: NODE_H / 2 },
    { x: NODE_W + STUB, y: NODE_H / 2 },
    { x: NODE_W + STUB, y: (NODE_H / 2 + 40 + NODE_H / 2) / 2 },
    { x: 300 - STUB, y: (NODE_H / 2 + 40 + NODE_H / 2) / 2 },
    { x: 300 - STUB, y: 40 + NODE_H / 2 },
    { x: 300, y: 40 + NODE_H / 2 },
  ]);
});

test("a stack leaves the bottom and top by 14", () => {
  const points = routeNodes(node("a", 80, 80), node("b", 80, 200));
  assert.deepEqual(points, [
    { x: 80 + NODE_W / 2, y: 80 + NODE_H },
    { x: 80 + NODE_W / 2, y: 80 + NODE_H + STUB },
    { x: 80 + NODE_W / 2, y: 200 - STUB },
    { x: 80 + NODE_W / 2, y: 200 },
  ]);
});

test("a pinned side stays put when the other node is on the opposite side", () => {
  const a = node("a", 300, 80);
  const b = node("b", 40, 80);
  const pinned = routeNodes(a, b, "right", null);
  const automatic = routeNodes(a, b);
  assert.equal(pinned[0]?.x, 300 + NODE_W);
  assert.equal(automatic[0]?.x, 300);
});

test("a point outside the dot hits the port, and the chip interior does not", () => {
  const a = node("a", 80, 80);
  const right = { x: 80 + NODE_W + 10, y: 80 + NODE_H / 2 };
  const center = { x: 80 + NODE_W / 2, y: 80 + NODE_H / 2 };
  assert.equal(portOnNode(a, right, 15), "right");
  assert.equal(portOnNode(a, { x: right.x + 10, y: right.y }, 15), null);
  assert.equal(portOnNode(a, center, 15), null);
});

test("moving a node recomputes the end from its position", () => {
  const a = node("a", 80, 80);
  const b = node("b", 360, 80);
  const before = routeNodes(a, b);
  b.x = 376;
  const after = routeNodes(a, b);
  assert.equal(before[before.length - 1]?.x, 360);
  assert.equal(after[after.length - 1]?.x, 376);
  assert.equal(after[0]?.x, 80 + NODE_W);
});
