import assert from "node:assert/strict";
import test from "node:test";
import { isDoubleTap, recordTap, TAP_MS } from "./tap.ts";

test("a second tap on the same node within 320ms opens the editor", () => {
  const first = recordTap(null, "a", 1000);
  assert.equal(isDoubleTap(first, "a", 1000 + TAP_MS - 1), true);
  assert.equal(isDoubleTap(first, "a", 1000 + TAP_MS), false);
  assert.equal(isDoubleTap(first, "b", 1100), false);
});

test("an empty-canvas tap clears the count", () => {
  const first = recordTap(null, "a", 1000);
  const cleared = recordTap(first, null, 1100);
  assert.equal(cleared, null);
  assert.equal(isDoubleTap(cleared, "a", 1200), false);
});
