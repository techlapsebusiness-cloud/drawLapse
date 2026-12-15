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

test("clear and removal of the selected item close the panel; removal of others does not", () => {
  const a = panelReducer(PANEL_NONE, { type: "select", itemId: "a" });
  assert.equal(panelReducer(a, { type: "clear" }), PANEL_NONE);
  assert.equal(panelReducer(a, { type: "removed", itemIds: ["x", "a"] }), PANEL_NONE);
  assert.equal(panelReducer(a, { type: "removed", itemIds: ["x"] }), a);
});
