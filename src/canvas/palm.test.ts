import assert from "node:assert/strict";
import test from "node:test";
import { PALM_GRACE_MS, canDraw, discardsTouchGesture, isPalm, singleTouch, type PalmView } from "./palm.ts";

const fresh = (): PalmView => ({
  penSeen: false,
  penDown: false,
  penHovering: false,
  lastPenUp: -Infinity,
  touchCount: 1,
  fingerDraws: false,
});

test("pen and mouse draw; a finger draws only until a pen has been seen", () => {
  const view = fresh();
  assert.equal(canDraw("pen", view), true);
  assert.equal(canDraw("mouse", view), true);
  assert.equal(canDraw("touch", view), true);
  view.penSeen = true;
  assert.equal(canDraw("pen", view), true);
  assert.equal(canDraw("mouse", view), true);
  assert.equal(canDraw("touch", view), false);
  view.fingerDraws = true;
  assert.equal(canDraw("touch", view), true);
});

test("a single touch in the pen window is a palm; two touches never are", () => {
  const view = fresh();
  view.penSeen = true;
  view.penDown = true;
  assert.equal(isPalm("touch", view, 1_000), true);
  assert.equal(isPalm("pen", view, 1_000), false);
  view.touchCount = 2;
  assert.equal(isPalm("touch", view, 1_000), false);

  view.touchCount = 1;
  view.penDown = false;
  view.penHovering = true;
  assert.equal(isPalm("touch", view, 1_000), true);

  view.penHovering = false;
  view.lastPenUp = 1_000;
  assert.equal(isPalm("touch", view, 1_000 + PALM_GRACE_MS - 1), true);
  assert.equal(isPalm("touch", view, 1_000 + PALM_GRACE_MS), false);
});

test("finger draws bypasses the palm window", () => {
  const view = fresh();
  view.penSeen = true;
  view.penDown = true;
  view.fingerDraws = true;
  assert.equal(isPalm("touch", view, 1_000), false);
  assert.equal(singleTouch(view, 1_000), "tool");
});

test("one finger pans after a pen, and drops while the pen is down", () => {
  const view = fresh();
  assert.equal(singleTouch(view, 5_000), "tool");
  view.penSeen = true;
  view.lastPenUp = 1_000;
  assert.equal(singleTouch(view, 1_000 + PALM_GRACE_MS + 50), "pan");
  view.penDown = true;
  assert.equal(singleTouch(view, 9_000), "drop");
  view.penDown = false;
  view.penHovering = true;
  assert.equal(singleTouch(view, 9_000), "drop");
});

test("a finger stroke is discarded when the pen arrives; a pinch is not this helper's job", () => {
  assert.equal(discardsTouchGesture(true, false), true);
  assert.equal(discardsTouchGesture(false, false), false);
  assert.equal(discardsTouchGesture(true, true), false);
});
