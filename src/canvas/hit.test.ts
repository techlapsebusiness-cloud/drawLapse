import assert from "node:assert/strict";
import test from "node:test";
import { panBy, screenPt, toScreen, worldPt, zoomAt, type Viewport } from "./coords.ts";
import { nodeAt, nodeHit, pickSelectable, topmostNode } from "./hit.ts";
import { NODE_H, NODE_W, strokePt, type Item, type Node } from "./scene.ts";

function node(id: string, x: number, y: number): Node {
  return { type: "node", id, x, y, kind: "basic", icon: null, title: id, detail: "" };
}

const items = (nodes: Node[]): Item[] => nodes;

test("a node hit is its world rectangle, border included", () => {
  const n = node("a", 80, 140);
  assert.equal(nodeHit(n, worldPt(80, 140)), true);
  assert.equal(nodeHit(n, worldPt(80 + NODE_W, 140 + NODE_H)), true);
  assert.equal(nodeHit(n, worldPt(80 + NODE_W / 2, 140 + NODE_H / 2)), true);
  assert.equal(nodeHit(n, worldPt(79, 150)), false);
  assert.equal(nodeHit(n, worldPt(80 + NODE_W + 1, 150)), false);
  assert.equal(nodeHit(n, worldPt(100, 139)), false);
  assert.equal(nodeHit(n, worldPt(100, 140 + NODE_H + 1)), false);
});

test("the node drawn last wins, and strokes are not nodes", () => {
  const under = node("under", 0, 0);
  const over = node("over", 10, 10);
  const stroke: Item = {
    type: "stroke",
    id: "s",
    pts: [],
    color: "#fff",
    size: 2,
    style: "solid",
    opacity: 1,
    t0: 0,
    t1: 0,
  };
  assert.equal(topmostNode([under, stroke, over], worldPt(20, 20))?.id, "over");
  assert.equal(topmostNode([under], worldPt(20, 20))?.id, "under");
  assert.equal(topmostNode([stroke], worldPt(20, 20)), null);
});

test("pan 2000px and zoom to 40% leave the node in place and the hit test accurate", () => {
  const n = node("api", 80, 140);
  const list = items([n]);
  const inside = worldPt(100, 155);
  let v: Viewport = { x: 0, y: 0, zoom: 1 };
  const before = toScreen(inside, v);
  assert.equal(nodeAt(list, before, v)?.id, "api");

  v = panBy(v, -2000, 0);
  assert.equal(v.x, 2000);
  assert.equal(n.x, 80);
  assert.equal(n.y, 140);
  assert.equal(nodeAt(list, toScreen(inside, v), v)?.id, "api");
  assert.equal(nodeAt(list, before, v), null);

  const anchor = screenPt(444, 350);
  v = zoomAt(v, anchor, 0.4);
  assert.equal(v.zoom, 0.4);
  assert.equal(n.x, 80);
  assert.equal(n.y, 140);
  const screen = toScreen(inside, v);
  assert.equal(nodeAt(list, screen, v)?.id, "api");
  const edge = toScreen(worldPt(n.x, inside.y), v);
  assert.equal(nodeAt(list, screenPt(edge.x + 1, edge.y), v)?.id, "api");
  assert.equal(nodeAt(list, screenPt(edge.x - 1, edge.y), v), null);
});

test("the later item wins between a node and a stroke", () => {
  const n = node("box", 0, 0);
  const stroke: Item = {
    type: "stroke",
    id: "ink",
    pts: [strokePt(0, 10, 0.5, 0, Math.PI / 2), strokePt(40, 10, 0.5, 16, Math.PI / 2)],
    color: "#fff",
    size: 4,
    style: "solid",
    opacity: 1,
    t0: 0,
    t1: 16,
  };
  assert.equal(pickSelectable([stroke, n], worldPt(10, 10), 8)?.id, "box");
  assert.equal(pickSelectable([n, stroke], worldPt(10, 10), 8)?.id, "ink");
  assert.equal(pickSelectable([n], worldPt(400, 400), 8), null);
});
