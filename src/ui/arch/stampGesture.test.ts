import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { reduceStampGesture, type StampGesture } from "./stampGesture.ts";

function down(t = 0): StampGesture {
  const next = reduceStampGesture(null, { type: "down", pointerId: 1, x: 100, y: 200, t });
  assert.deepEqual(next.effects, [{ kind: "capture" }]);
  assert.ok(next.state);
  return next.state;
}

test("a tall move on a finger is a scroll and does not arm", () => {
  let state: StampGesture | null = down();
  const scrolled = reduceStampGesture(state, {
    type: "move",
    pointerId: 1,
    x: 104,
    y: 220,
    t: 40,
    coarse: true,
  });
  assert.equal(scrolled.state, null);
  assert.deepEqual(
    scrolled.effects.map((effect) => effect.kind),
    ["release", "scroll"],
  );
  const up = reduceStampGesture(scrolled.state, { type: "up", pointerId: 1, x: 104, y: 220 });
  assert.deepEqual(up.effects, []);
});

test("a wide move on a finger starts a drag, and release is not a tap", () => {
  let state: StampGesture | null = down();
  const drag = reduceStampGesture(state, {
    type: "move",
    pointerId: 1,
    x: 120,
    y: 204,
    t: 30,
    coarse: true,
  });
  assert.equal(drag.state?.phase, "dragging");
  assert.equal(drag.effects[0]?.kind, "drag-start");
  const up = reduceStampGesture(drag.state, { type: "up", pointerId: 1, x: 130, y: 204 });
  assert.equal(up.state, null);
  assert.deepEqual(
    up.effects.map((effect) => effect.kind),
    ["release", "drag-end"],
  );
});

test("a finger can drag on a diagonal after holding", () => {
  const state = down(0);
  const early = reduceStampGesture(state, {
    type: "move",
    pointerId: 1,
    x: 112,
    y: 212,
    t: 100,
    coarse: true,
  });
  assert.equal(early.state?.phase, "pending");
  assert.deepEqual(early.effects, []);
  const held = reduceStampGesture(early.state, {
    type: "move",
    pointerId: 1,
    x: 112,
    y: 212,
    t: 220,
    coarse: true,
  });
  assert.equal(held.state?.phase, "dragging");
  assert.equal(held.effects[0]?.kind, "drag-start");
});

test("a clear vertical move stays a scroll even after the hold", () => {
  const state = down(0);
  const move = reduceStampGesture(state, {
    type: "move",
    pointerId: 1,
    x: 104,
    y: 230,
    t: 400,
    coarse: true,
  });
  assert.equal(move.state, null);
  assert.equal(move.effects.some((effect) => effect.kind === "scroll"), true);
});

test("a short release arms, and a medium release does neither", () => {
  const tap = reduceStampGesture(down(), { type: "up", pointerId: 1, x: 104, y: 204 });
  assert.deepEqual(
    tap.effects.map((effect) => effect.kind),
    ["release", "tap"],
  );
  const miss = reduceStampGesture(down(), { type: "up", pointerId: 1, x: 100, y: 209 });
  assert.deepEqual(
    miss.effects.map((effect) => effect.kind),
    ["release"],
  );
});

test("a fine pointer drags at 4px in any direction", () => {
  const state = down();
  const drag = reduceStampGesture(state, {
    type: "move",
    pointerId: 1,
    x: 100,
    y: 204,
    t: 16,
    coarse: false,
  });
  assert.equal(drag.state?.phase, "dragging");
  const up = reduceStampGesture(drag.state, { type: "up", pointerId: 1, x: 100, y: 204 });
  assert.equal(up.effects[1]?.kind, "drag-end");
});

test("pointerup and a second finger do not steal the gesture", () => {
  const state = down();
  const other = reduceStampGesture(state, { type: "down", pointerId: 2, x: 0, y: 0, t: 5 });
  assert.equal(other.state, state);
  assert.deepEqual(other.effects, []);
  const foreign = reduceStampGesture(state, { type: "up", pointerId: 2, x: 0, y: 0 });
  assert.equal(foreign.state?.phase, "pending");
});

test("tiles keep vertical panning", () => {
  const css = readFileSync(new URL("../chrome/chrome.module.css", import.meta.url), "utf8");
  assert.match(css, /\.stamp\s*\{[^}]*touch-action:\s*pan-y;/s);
});
