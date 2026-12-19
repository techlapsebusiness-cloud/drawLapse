import assert from "node:assert/strict";
import test from "node:test";
import { reduceChipGesture, type ChipGesture } from "./chipGesture.ts";

test("a short press arms, and a sideways move drags", () => {
  const down = reduceChipGesture(null, { type: "down", pointerId: 1, x: 10, y: 10, t: 0 });
  const tap = reduceChipGesture(down.state, { type: "up", pointerId: 1, x: 12, y: 11 });
  assert.equal(tap.state, null);
  assert.equal(tap.effects.some((effect) => effect.kind === "tap"), true);

  const again = reduceChipGesture(null, { type: "down", pointerId: 1, x: 0, y: 0, t: 0 });
  const drag = reduceChipGesture(again.state, { type: "move", pointerId: 1, x: 12, y: 1, t: 20, coarse: false });
  assert.equal(drag.state?.phase, "dragging");
  assert.equal(drag.effects[0]?.kind, "drag-start");
});

test("a coarse vertical move is a scroll, not a drag", () => {
  const down = reduceChipGesture(null, { type: "down", pointerId: 1, x: 0, y: 0, t: 0 });
  const scroll = reduceChipGesture(down.state as ChipGesture, { type: "move", pointerId: 1, x: 1, y: 20, t: 30, coarse: true });
  assert.equal(scroll.state, null);
  assert.equal(scroll.effects.some((effect) => effect.kind === "scroll"), true);
});
