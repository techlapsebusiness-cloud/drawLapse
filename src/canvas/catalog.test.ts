import assert from "node:assert/strict";
import test from "node:test";
import { COMPONENTS } from "../data/components.ts";
import { KINDS } from "./scene.ts";
import { BASIC_SHAPES, chipCount, chipsFor, placeOrigin } from "./catalog.ts";

test("the Basic grid is the eleven shapes, and plain box has no icon", () => {
  assert.equal(BASIC_SHAPES.length, 11);
  assert.equal(BASIC_SHAPES[0]?.id, "plain");
  assert.equal(BASIC_SHAPES[0]?.icon, null);
  assert.equal(new Set(BASIC_SHAPES.map((shape) => shape.id)).size, 11);
});

test("every library component sits in exactly one kind, and Basic has eleven", () => {
  assert.equal(chipCount("basic"), 11);
  const icons = KINDS.filter((kind) => kind !== "basic").flatMap((kind) => chipsFor(kind).map((chip) => chip.icon));
  assert.equal(icons.length, COMPONENTS.length);
  assert.equal(new Set(icons).size, COMPONENTS.length);
  assert.ok(chipsFor("client").some((chip) => chip.title === "Client"));
  assert.ok(chipsFor("data").some((chip) => chip.title === "Postgres"));
  assert.ok(chipsFor("msg").some((chip) => chip.title === "Kafka"));
});

test("a drop centres the chip and snaps its top-left to the grid", () => {
  assert.deepEqual(placeOrigin(400, 200), { x: 304, y: 184 });
});
