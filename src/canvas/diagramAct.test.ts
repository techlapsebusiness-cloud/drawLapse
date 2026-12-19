import assert from "node:assert/strict";
import test from "node:test";
import { alignSelection, deleteSelection, duplicateSelection, setEdgeStyle } from "./diagramAct.ts";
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
