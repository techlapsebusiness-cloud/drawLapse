import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ARCH_COLLAPSED_KEY,
  chipScrollBehavior,
  expandGroup,
  parseCollapsed,
  toggleCollapsed,
} from "./archCollapsed.ts";

test("collapsed groups persist as a list of group ids", () => {
  assert.equal(ARCH_COLLAPSED_KEY, "ic-arch-collapsed");
  assert.deepEqual(parseCollapsed(null), []);
  assert.deepEqual(parseCollapsed("not-json"), []);
  assert.deepEqual(parseCollapsed(JSON.stringify(["compute", "nope", "database"])), ["compute", "database"]);
  assert.deepEqual(toggleCollapsed(["compute"], "compute"), []);
  assert.deepEqual(toggleCollapsed(["compute"], "cache"), ["compute", "cache"]);
  assert.deepEqual(expandGroup(["compute", "cache"], "compute"), ["cache"]);
  assert.deepEqual(expandGroup(["cache"], "compute"), ["cache"]);
});

test("chip scroll is instant when motion is reduced", () => {
  assert.equal(chipScrollBehavior(false), "smooth");
  assert.equal(chipScrollBehavior(true), "auto");
});
