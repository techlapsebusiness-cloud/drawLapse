import assert from "node:assert/strict";
import test from "node:test";
import { armConnect, cancelConnect, connectPhase, startConnect, takeConnectTap } from "./connectMode.ts";
import { getScene, loadDoc } from "./doc.ts";
import { clearHistory, undo } from "./history.ts";
import { emptyScene, type Edge, type Node } from "./scene.ts";

function node(id: string, x: number): Node {
  return { type: "node", id, x, y: 40, kind: "basic", icon: null, title: id, detail: "" };
}

function reset(): void {
  const scene = emptyScene();
  scene.items = [node("a", 40), node("b", 280)];
  loadDoc(scene);
  clearHistory();
  cancelConnect();
}

test("connect from one node to another is one undo, with automatic sides", () => {
  reset();
  startConnect("a");
  assert.equal(connectPhase()?.from, "a");
  assert.equal(takeConnectTap("b"), "linked");
  assert.equal(connectPhase(), null);
  const edge = getScene().items.find((item): item is Edge => item.type === "edge");
  assert.ok(edge);
  assert.equal(edge.from, "a");
  assert.equal(edge.to, "b");
  assert.equal(edge.fromSide, null);
  assert.equal(edge.toSide, null);
  assert.equal(edge.style, "sync");
  undo();
  assert.equal(getScene().items.filter((item) => item.type === "edge").length, 0);
});

test("pressing connect on the same node cancels, and a tap on the source cancels", () => {
  reset();
  startConnect("a");
  startConnect("a");
  assert.equal(connectPhase(), null);
  startConnect("a");
  assert.equal(takeConnectTap("a"), "cancelled");
  assert.equal(getScene().items.filter((item) => item.type === "edge").length, 0);
});

test("an empty tap cancels, and the rail waits for a source before linking", () => {
  reset();
  startConnect("a");
  assert.equal(takeConnectTap(null), "cancelled");
  armConnect();
  assert.equal(connectPhase()?.from, null);
  assert.equal(takeConnectTap("a"), "armed");
  assert.equal(connectPhase()?.from, "a");
  assert.equal(takeConnectTap("b"), "linked");
  assert.equal(getScene().items.filter((item) => item.type === "edge").length, 1);
});
