import assert from "node:assert/strict";
import { test } from "node:test";
import { allSlotAngles, PINNED_CONTROL, RING_SLOT_LABELS, RING_SLOTS, toolAngle } from "./ringTools.ts";

test("ring has twelve slots, More last, Laser not on the ring", () => {
  assert.equal(RING_SLOTS.length, 12);
  assert.equal(RING_SLOTS[0], "pen");
  assert.equal(RING_SLOTS[11], "more");
  assert.equal(RING_SLOTS[4], "shapes");
  assert.ok(!(RING_SLOTS as readonly string[]).includes("laser"));
  assert.ok(!(RING_SLOTS as readonly string[]).includes("play"));
  assert.equal(PINNED_CONTROL, "play");
  assert.equal(RING_SLOT_LABELS.more, "More");
  assert.equal(RING_SLOT_LABELS.pen, "Pencil");
  assert.equal(RING_SLOT_LABELS.note, "Sticky note");
  assert.deepEqual([...RING_SLOTS], [
    "pen",
    "eraser",
    "select",
    "hand",
    "shapes",
    "arrow",
    "text",
    "note",
    "frame",
    "image",
    "stamp",
    "more",
  ]);
});

test("all twelve slots stay on the circle after picking arrow", () => {
  const arrowIndex = RING_SLOTS.indexOf("arrow");
  assert.equal(arrowIndex, 5);
  const laid = allSlotAngles(arrowIndex);
  assert.equal(laid.length, 12);
  assert.ok(laid.every((entry) => Number.isFinite(entry.deg)));
  const slots = laid.map((entry) => entry.slot);
  assert.ok(slots.includes("pen"));
  assert.ok(slots.includes("arrow"));
  const unique = new Set(laid.map((entry) => Math.round(entry.deg)));
  assert.equal(unique.size, 12);
  assert.notEqual(toolAngle(0, arrowIndex), null);
});

test("pencil is never dropped from the full circle", () => {
  for (let home = 0; home < RING_SLOTS.length; home++) {
    const pen = allSlotAngles(home).find((entry) => entry.slot === "pen");
    assert.ok(pen, `pen missing at homeOffset ${home}`);
  }
});
