import assert from "node:assert/strict";
import test from "node:test";
import { PANEL_NONE, panelReducer } from "./panel.ts";

test("nothing selected means no panel", () => {
  assert.deepEqual(PANEL_NONE, { kind: "none" });
});

test("selecting shows Properties; selecting again replaces it rather than stacking", () => {
  const a = panelReducer(PANEL_NONE, { type: "select", itemId: "a" });
  assert.deepEqual(a, { kind: "properties", itemId: "a" });
  assert.deepEqual(panelReducer(a, { type: "select", itemId: "b" }), { kind: "properties", itemId: "b" });
});

test("a kind opens the library, and tapping that kind again closes it", () => {
  const open = panelReducer(PANEL_NONE, { type: "library", group: "compute" });
  assert.deepEqual(open, { kind: "library", group: "compute" });
  assert.equal(panelReducer(open, { type: "library", group: "compute" }), PANEL_NONE);
  assert.deepEqual(panelReducer(open, { type: "library", group: "data" }), { kind: "library", group: "data" });
});

test("clearing a stroke leaves the library open", () => {
  const open = panelReducer(PANEL_NONE, { type: "library", group: "basic" });
  assert.equal(panelReducer(open, { type: "stroke" }), open);
  const props = panelReducer(open, { type: "select", itemId: "a" });
  assert.equal(panelReducer(props, { type: "stroke" }), PANEL_NONE);
});

test("clear and removal of the selected item close the panel; removal of others does not", () => {
  const a = panelReducer(PANEL_NONE, { type: "select", itemId: "a" });
  assert.equal(panelReducer(a, { type: "clear" }), PANEL_NONE);
  assert.equal(panelReducer(a, { type: "removed", itemIds: ["x", "a"] }), PANEL_NONE);
  assert.equal(panelReducer(a, { type: "removed", itemIds: ["x"] }), a);
});
