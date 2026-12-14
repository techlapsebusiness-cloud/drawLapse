import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isTypingTarget } from "../shortcuts.ts";

test("tool shortcuts bail for an input, a textarea, or contenteditable", () => {
  assert.equal(isTypingTarget({ tagName: "input" }), true);
  assert.equal(isTypingTarget({ tagName: "TEXTAREA" }), true);
  assert.equal(isTypingTarget({ tagName: "div", isContentEditable: true }), true);
  assert.equal(isTypingTarget({ tagName: "div", isContentEditable: false }), false);
  assert.equal(isTypingTarget({ tagName: "BUTTON" }), false);
  assert.equal(isTypingTarget(null), false);
});

test("the global key handler checks the active element, not only the event target", () => {
  const source = readFileSync(new URL("./input.ts", import.meta.url), "utf8");
  assert.match(source, /isTypingTarget\(event\.target\)/);
  assert.match(source, /isTypingTarget\(active\)/);
  assert.match(source, /document\.activeElement/);
});
