import assert from "node:assert/strict";
import test from "node:test";
import {
  DRAW_MS,
  STAGGER_CAP_MS,
  buildRevealOrder,
  easeOutCubic,
  edgeProgress,
  findPath,
  flowOffset,
  pathLength,
  pulseAlong,
  replayDuration,
  revealPlan,
  sliceByLength,
  staggerDelay,
} from "./motion.ts";
import type { Edge, Item, Node } from "./scene.ts";

function node(id: string, x: number): Node {
  return { type: "node", id, x, y: 0, kind: "compute", icon: null, title: id, detail: "" };
}

function edge(id: string, from: string, to: string): Edge {
  return { type: "edge", id, from, to, fromSide: null, toSide: null, style: "sync", label: "" };
}

test("easeOutCubic starts at 0 and lands at 1", () => {
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.ok(easeOutCubic(0.5) > 0.5);
});

test("sliceByLength interpolates the tip and keeps the head on the path", () => {
  const points = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
  ];
  assert.equal(pathLength(points), 20);
  const half = sliceByLength(points, 15);
  assert.equal(half.length, 3);
  assert.equal(half[2]!.x, 10);
  assert.equal(half[2]!.y, 5);
});

test("stagger for twelve connectors stays inside the cap", () => {
  assert.equal(staggerDelay(0, 12), 0);
  assert.ok(staggerDelay(11, 12) <= STAGGER_CAP_MS);
  assert.ok(staggerDelay(11, 12) < 11 * 80);
});

test("reveal order follows the graph, and a cycle's leftover edges go last", () => {
  const chain: Item[] = [node("a", 0), node("b", 40), node("c", 80), edge("ab", "a", "b"), edge("bc", "b", "c")];
  assert.deepEqual(buildRevealOrder(chain), ["ab", "bc"]);
  const fed: Item[] = [
    node("s", -40),
    node("a", 0),
    node("b", 40),
    edge("sa", "s", "a"),
    edge("ab", "a", "b"),
    edge("ba", "b", "a"),
  ];
  assert.deepEqual(buildRevealOrder(fed), ["sa", "ab", "ba"]);
  const closed: Item[] = [node("a", 0), node("b", 40), edge("ab", "a", "b"), edge("ba", "b", "a")];
  assert.deepEqual(buildRevealOrder(closed), ["ab", "ba"]);
  assert.ok(revealPlan(closed).duration >= DRAW_MS);
});

test("a twenty-edge diagram finishes in about two seconds", () => {
  const items: Item[] = [node("n0", 0)];
  for (let i = 1; i <= 20; i++) {
    items.push(node(`n${i}`, i * 40));
    items.push(edge(`e${i}`, `n${i - 1}`, `n${i}`));
  }
  const plan = revealPlan(items);
  assert.ok(plan.duration <= STAGGER_CAP_MS + DRAW_MS);
  assert.ok(plan.duration >= DRAW_MS);
  assert.equal(edgeProgress(plan, "e1", 0, false), 0);
  assert.equal(edgeProgress(plan, "e1", plan.duration, false), 1);
});

test("a twelve-node chain reveals in under 1.5s", () => {
  const items: Item[] = [];
  for (let i = 0; i < 12; i++) items.push(node(`n${i}`, i * 40));
  for (let i = 0; i < 11; i++) items.push(edge(`e${i}`, `n${i}`, `n${i + 1}`));
  const plan = revealPlan(items);
  assert.ok(plan.duration < 1500);
  assert.ok(plan.duration >= DRAW_MS);
  assert.equal(edgeProgress(plan, "e0", 0, false), 0);
  assert.equal(edgeProgress(plan, "e0", plan.duration, false), 1);
  assert.equal(edgeProgress(plan, "e1", 0, true), 0);
  assert.equal(edgeProgress(plan, "e0", 0, true), 1);
});

test("findPath walks directed connectors", () => {
  const items: Item[] = [node("a", 0), node("b", 40), node("c", 80), edge("ab", "a", "b"), edge("bc", "b", "c")];
  assert.deepEqual(findPath(items, "a", "c"), { nodes: ["a", "b", "c"], edges: ["ab", "bc"] });
  assert.equal(findPath(items, "c", "a"), null);
});

test("flow offset is zero at the period boundary and negative in between", () => {
  const speed = 40;
  const pattern = 14;
  const period = (pattern / speed) * 1000;
  assert.equal(flowOffset(0, speed), 0);
  assert.ok(flowOffset(period / 2, speed) < 0);
  assert.ok(Math.abs(flowOffset(period, speed)) < 1e-9);
});

test("the pulse is a function of t and pauses at the end of a hop", () => {
  const a = pulseAlong(0, ["e"], [100]);
  const b = pulseAlong(0, ["e"], [100]);
  assert.deepEqual(a, b);
  const pause = pulseAlong(300, ["e"], [100]);
  assert.equal(pause?.pause, true);
  assert.equal(pause?.dist, 100);
});

test("replay duration is the connector walkthrough and ignores stroke timestamps", () => {
  const items: Item[] = [
    {
      type: "stroke",
      id: "s",
      pts: [],
      color: "#fff",
      size: 3,
      style: "solid",
      opacity: 1,
      t0: 1000,
      t1: 9000,
    },
    node("a", 0),
    node("b", 40),
    edge("e", "a", "b"),
  ];
  assert.equal(replayDuration(items), DRAW_MS);
});
