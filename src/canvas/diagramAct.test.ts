import assert from "node:assert/strict";
import test from "node:test";
import { alignSelection, deleteSelection, duplicateSelection, nudgeSelection, setEdgeStyle, setNodeIcon, setNodeKind } from "./diagramAct.ts";
import { diagramSelection, setDiagramSelection } from "./diagramSel.ts";
import { getScene, loadDoc } from "./doc.ts";
import { clearHistory, undo } from "./history.ts";
import { emptyScene, type Edge, type Node } from "./scene.ts";

function node(id: string, x: number, y: number): Node {
  return { type: "node", id, x, y, kind: "basic", icon: null, title: id, detail: "" };
}

function edge(id: string, from: string, to: string): Edge {
  return { type: "edge", id, from, to, fromSide: null, toSide: null, style: "sync", label: "" };
}

function reset(items: (Node | Edge)[]): void {
  const scene = emptyScene();
  scene.items = items;
  loadDoc(scene);
  clearHistory();
  setDiagramSelection([], null);
}

test("duplicate offsets copies by 24 and selects them", () => {
  reset([node("a", 40, 40), node("b", 200, 40), edge("e", "a", "b")]);
  setDiagramSelection(["a", "b"], null);
  duplicateSelection();
  const items = getScene().items;
  assert.equal(items.length, 6);
  const copies = items.filter((item) => item.type === "node" && item.id !== "a" && item.id !== "b");
  assert.equal(copies.length, 2);
  assert.equal(copies[0]?.type === "node" && copies[0].x, 64);
  assert.equal(copies[0]?.type === "node" && copies[0].y, 64);
  const copiedEdge = items.find((item) => item.type === "edge" && item.id !== "e");
  assert.equal(copiedEdge?.type === "edge" && copies.some((node) => node.id === copiedEdge.from), true);
  assert.deepEqual(diagramSelection().nodes, copies.map((item) => item.id));
  undo();
  assert.equal(getScene().items.length, 3);
});

test("align sets every selected x to the leftmost", () => {
  reset([node("a", 80, 10), node("b", 40, 80), node("c", 120, 20)]);
  setDiagramSelection(["a", "b", "c"], null);
  alignSelection();
  const xs = getScene().items.flatMap((item) => (item.type === "node" ? [item.x] : []));
  assert.deepEqual(xs, [40, 40, 40]);
  undo();
  assert.deepEqual(
    getScene().items.flatMap((item) => (item.type === "node" ? [item.x] : [])),
    [80, 40, 120],
  );
});

test("deleting a node removes its connectors in the same undo", () => {
  reset([node("a", 0, 0), node("b", 200, 0), edge("e", "a", "b")]);
  setDiagramSelection(["a"], null);
  deleteSelection();
  assert.deepEqual(
    getScene().items.map((item) => item.id),
    ["b"],
  );
  undo();
  assert.deepEqual(
    getScene().items.map((item) => item.id),
    ["a", "b", "e"],
  );
});

test("deleting a box with three wires is one undo", () => {
  reset([
    node("hub", 0, 0),
    node("a", 200, 0),
    node("b", 200, 40),
    node("c", 200, 80),
    edge("e1", "hub", "a"),
    edge("e2", "hub", "b"),
    edge("e3", "hub", "c"),
  ]);
  setDiagramSelection(["hub"], null);
  deleteSelection();
  assert.deepEqual(
    getScene().items.map((item) => item.id),
    ["a", "b", "c"],
  );
  undo();
  assert.deepEqual(
    getScene().items.map((item) => item.id),
    ["hub", "a", "b", "c", "e1", "e2", "e3"],
  );
});

test("icon none then Kafka is one undo each, and kind keeps the icon", () => {
  reset([node("a", 0, 0)]);
  setDiagramSelection(["a"], null);
  setNodeIcon(null);
  setNodeIcon("kafka");
  let item = getScene().items.find((entry) => entry.id === "a");
  assert.equal(item?.type === "node" && item.icon, "kafka");
  setNodeKind("data");
  item = getScene().items.find((entry) => entry.id === "a");
  assert.equal(item?.type === "node" && item.kind, "data");
  assert.equal(item?.type === "node" && item.icon, "kafka");
  undo();
  item = getScene().items.find((entry) => entry.id === "a");
  assert.equal(item?.type === "node" && item.kind, "basic");
  undo();
  item = getScene().items.find((entry) => entry.id === "a");
  assert.equal(item?.type === "node" && item.icon, null);
});

test("nudge moves the selection by the given delta in one undo", () => {
  reset([node("a", 40, 40), node("b", 80, 40)]);
  setDiagramSelection(["a", "b"], null);
  nudgeSelection(8, 0);
  assert.deepEqual(
    getScene().items.flatMap((item) => (item.type === "node" ? [item.x, item.y] : [])),
    [48, 40, 88, 40],
  );
  nudgeSelection(0, 80);
  const moved = getScene().items.find((item) => item.id === "a");
  assert.equal(moved?.type === "node" && moved.y, 120);
  undo();
  undo();
  const back = getScene().items.find((item) => item.id === "a");
  assert.equal(back?.type === "node" && back.x, 40);
  assert.equal(back?.type === "node" && back.y, 40);
});

test("a held arrow is one undo", () => {
  reset([node("a", 40, 40)]);
  setDiagramSelection(["a"], null);
  nudgeSelection(8, 0);
  nudgeSelection(8, 0, true);
  nudgeSelection(8, 0, true);
  const moved = getScene().items.find((item) => item.id === "a");
  assert.equal(moved?.type === "node" && moved.x, 64);
  undo();
  const back = getScene().items.find((item) => item.id === "a");
  assert.equal(back?.type === "node" && back.x, 40);
  assert.equal(undo(), false);
});

test("a connector style change is one undo", () => {
  reset([node("a", 0, 0), node("b", 200, 0), edge("e", "a", "b")]);
  setDiagramSelection([], "e");
  setEdgeStyle("async");
  const item = getScene().items.find((entry) => entry.id === "e");
  assert.equal(item?.type === "edge" && item.style, "async");
  undo();
  const back = getScene().items.find((entry) => entry.id === "e");
  assert.equal(back?.type === "edge" && back.style, "sync");
});
