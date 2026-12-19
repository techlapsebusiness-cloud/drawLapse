import assert from "node:assert/strict";
import test from "node:test";
import { getScene, loadDoc } from "./doc.ts";
import { canRedo, canUndo, clearHistory, commit, redo, undo } from "./history.ts";
import { emptyScene, serializeScene, strokePt, type Stroke } from "./scene.ts";

function stroke(id: string, y: number): Stroke {
  return {
    type: "stroke",
    id,
    pts: [strokePt(0, y, 0.5, 0, Math.PI / 2), strokePt(40, y + 3, 0.7, 12, 1.2)],
    color: "#f0ece4",
    size: 2.4,
    style: "solid",
    opacity: 1,
    t0: 1000,
    t1: 1012,
  };
}

function reset(): void {
  loadDoc(emptyScene());
  clearHistory();
}

/** Drawing identity. `updatedAt` moves on every undo, so it is not part of the restored scene. */
const snap = (): string => serializeScene(getScene()).replace(/"updatedAt":\d+,/, "");

test("undoing twenty strokes restores every earlier scene exactly, in order", () => {
  reset();
  const states = [snap()];
  for (let i = 0; i < 20; i++) {
    commit({ kind: "add", entries: [{ item: stroke(`s${i}`, i * 10), index: getScene().items.length }] });
    states.push(snap());
  }
  for (let i = 19; i >= 0; i--) {
    assert.equal(undo(), true);
    assert.equal(snap(), states[i]);
  }
  assert.equal(canUndo(), false);
  for (let i = 1; i <= 20; i++) {
    assert.equal(redo(), true);
    assert.equal(snap(), states[i]);
  }
  assert.equal(canRedo(), false);
});

test("one erase gesture over four strokes is one entry; one undo restores all four in place", () => {
  reset();
  for (let i = 0; i < 10; i++) commit({ kind: "add", entries: [{ item: stroke(`s${i}`, i * 10), index: i }] });
  const before = snap();
  const items = getScene().items;
  const entries = [1, 3, 4, 7].map((index) => ({ item: items[index]!, index }));
  commit({ kind: "remove", entries });
  assert.deepEqual(
    getScene().items.map((s) => s.id),
    ["s0", "s2", "s5", "s6", "s8", "s9"],
  );
  assert.equal(undo(), true);
  assert.equal(snap(), before);
  assert.equal(redo(), true);
  assert.equal(getScene().items.length, 6);
  assert.equal(undo(), true);
  assert.equal(snap(), before);
});

test("undo keeps the identical stroke objects; nothing is copied or re-derived", () => {
  reset();
  const s = stroke("only", 0);
  commit({ kind: "add", entries: [{ item: s, index: 0 }] });
  commit({ kind: "remove", entries: [{ item: s, index: 0 }] });
  undo();
  assert.equal(getScene().items[0], s);
});

test("one move entry restores every node in the gesture", () => {
  reset();
  const a = { type: "node" as const, id: "a", x: 80, y: 80, kind: "basic" as const, icon: null, title: "a", detail: "" };
  const b = { type: "node" as const, id: "b", x: 160, y: 80, kind: "basic" as const, icon: null, title: "b", detail: "" };
  commit({ kind: "add", entries: [{ item: a, index: 0 }] });
  commit({ kind: "add", entries: [{ item: b, index: 1 }] });
  commit({
    kind: "move",
    entries: [
      { id: "a", fromX: 80, fromY: 80, toX: 96, toY: 80 },
      { id: "b", fromX: 160, fromY: 80, toX: 176, toY: 80 },
    ],
  });
  const moved = getScene().items.filter((item) => item.type === "node");
  assert.equal(moved[0]?.type === "node" && moved[0].x, 96);
  assert.equal(moved[1]?.type === "node" && moved[1].x, 176);
  undo();
  assert.equal(a.x, 80);
  assert.equal(b.x, 160);
  redo();
  assert.equal(a.x, 96);
  assert.equal(b.x, 176);
});

test("one quick-add entry removes the node and its connector together", () => {
  reset();
  const node = { type: "node" as const, id: "n", x: 80, y: 80, kind: "basic" as const, icon: null, title: "Box", detail: "" };
  const edge = { type: "edge" as const, id: "e", from: "src", to: "n", fromSide: "right" as const, toSide: null, style: "sync" as const, label: "" };
  commit({
    kind: "add",
    entries: [
      { item: node, index: 0 },
      { item: edge, index: 1 },
    ],
  });
  assert.deepEqual(
    getScene().items.map((item) => item.id),
    ["n", "e"],
  );
  assert.equal(undo(), true);
  assert.equal(getScene().items.length, 0);
  assert.equal(redo(), true);
  assert.deepEqual(
    getScene().items.map((item) => item.id),
    ["n", "e"],
  );
});

test("a text edit is written by the next save", () => {
  reset();
  const node = { type: "node" as const, id: "n", x: 0, y: 0, kind: "basic" as const, icon: null, title: "Plain box", detail: "" };
  commit({ kind: "add", entries: [{ item: node, index: 0 }] });
  assert.match(serializeScene(getScene()), /"title":"Plain box"/);
  commit({ kind: "text", id: "n", fromTitle: "Plain box", fromDetail: "", toTitle: "Checkout", toDetail: "" });
  assert.match(serializeScene(getScene()), /"title":"Checkout"/);
  undo();
  assert.match(serializeScene(getScene()), /"title":"Plain box"/);
});

test("editing a node's text is one undo", () => {
  reset();
  const node = { type: "node" as const, id: "n", x: 0, y: 0, kind: "compute" as const, icon: null, title: "Server", detail: "" };
  commit({ kind: "add", entries: [{ item: node, index: 0 }] });
  commit({ kind: "text", id: "n", fromTitle: "Server", fromDetail: "", toTitle: "Server", toDetail: "go · 6 pods" });
  assert.equal(node.detail, "go · 6 pods");
  undo();
  assert.equal(node.detail, "");
  assert.equal(node.title, "Server");
});

test("a connector label is one undo, and an empty label is saved empty", () => {
  reset();
  const edge = {
    type: "edge" as const,
    id: "e",
    from: "a",
    to: "b",
    fromSide: null,
    toSide: null,
    style: "sync" as const,
    label: "",
  };
  commit({ kind: "add", entries: [{ item: edge, index: 0 }] });
  commit({ kind: "label", id: "e", from: "", to: "https" });
  assert.equal(edge.label, "https");
  assert.match(serializeScene(getScene()), /"label":"https"/);
  commit({ kind: "label", id: "e", from: "https", to: "" });
  assert.equal(edge.label, "");
  assert.match(serializeScene(getScene()), /"label":""/);
  undo();
  assert.equal(edge.label, "https");
});

test("a new commit clears redo", () => {
  reset();
  commit({ kind: "add", entries: [{ item: stroke("a", 0), index: 0 }] });
  undo();
  assert.equal(canRedo(), true);
  commit({ kind: "add", entries: [{ item: stroke("b", 0), index: 0 }] });
  assert.equal(canRedo(), false);
  assert.equal(redo(), false);
});
