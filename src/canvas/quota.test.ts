import assert from "node:assert/strict";
import test from "node:test";
import { atFreeLimit, editableIds, isReadOnly, leastRecentEditable, liveRows, quotaLabel } from "./quota.ts";

const row = (id: string, updatedAt: number, deletedAt: number | null = null) => ({ id, updatedAt, deletedAt });

test("free keeps the two most recently modified canvases editable", () => {
  const rows = [row("old", 1), row("mid", 2), row("new", 3), row("gone", 9, 8)];
  assert.deepEqual([...editableIds(rows, false)].sort(), ["mid", "new"]);
  assert.equal(isReadOnly("old", rows, false), true);
  assert.equal(isReadOnly("new", rows, false), false);
  assert.equal(liveRows(rows).length, 3);
  assert.equal(atFreeLimit(rows, false), true);
});

test("pro keeps every live canvas editable", () => {
  const rows = [row("a", 1), row("b", 2), row("c", 3)];
  assert.equal(editableIds(rows, true).size, 3);
  assert.equal(atFreeLimit(rows, true), false);
});

test("make editable swaps with the least recently modified active canvas", () => {
  const rows = [row("a", 30), row("b", 20), row("c", 10)];
  assert.equal(leastRecentEditable(rows, false), "b");
});

test("quota copy shows from the first canvas", () => {
  assert.equal(quotaLabel(1, false), "1 of 2 canvases used");
  assert.equal(quotaLabel(2, false), "2 of 2 canvases used");
});
