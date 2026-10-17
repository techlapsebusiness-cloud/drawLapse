import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  TAP_SLOP,
  beginDrag,
  beginRotate,
  clockDeg,
  createDragSession,
  createRotateSession,
  endDrag,
  endRotate,
  moveDrag,
  moveRotate,
  unwrapDelta,
} from "./gestures.ts";

test("6px move followed by pointerup is a tap, not a drag", () => {
  const session = createDragSession({ x: 100, y: 100 });
  beginDrag(session, 1, 10, 10, { x: 100, y: 100 });
  assert.equal(moveDrag(session, 1, 14, 14), null);
  const end = endDrag(session, 1);
  assert.ok(end);
  assert.equal(end.wasDrag, false);
  assert.ok(Math.hypot(4, 4) < TAP_SLOP);
});

test("synthetic drag of 40px moves the puck 40px", () => {
  const session = createDragSession({ x: 200, y: 180 });
  beginDrag(session, 1, 50, 60, { x: 200, y: 180 });
  const moved = moveDrag(session, 1, 90, 60);
  assert.ok(moved);
  assert.equal(moved.x, 240);
  assert.equal(moved.y, 180);
  const end = endDrag(session, 1);
  assert.ok(end?.wasDrag);
  assert.equal(end.x, 240);
  assert.equal(end.y, 180);
});

test("pointercancel mid-drag leaves no stuck state", () => {
  const session = createDragSession({ x: 10, y: 10 });
  beginDrag(session, 7, 0, 0, { x: 10, y: 10 });
  moveDrag(session, 7, 40, 0);
  const end = endDrag(session, 7);
  assert.ok(end?.wasDrag);
  assert.equal(session.id, null);
  assert.equal(session.dragging, false);
  assert.equal(endDrag(session, 7), null);
});

test("rotation across the ±180° boundary accumulates continuously", () => {
  assert.equal(Math.round(unwrapDelta(-170, 170)), 20);
  assert.equal(Math.round(unwrapDelta(170, -170)), -20);
  const session = createRotateSession();
  beginRotate(session, 1, 0, -40, { x: 0, y: 0 }, 0);
  let last = session.rotation;
  for (let i = 1; i <= 36; i++) {
    const t = (i / 36) * Math.PI * 2;
    const next = moveRotate(session, 1, Math.sin(t) * 40, -Math.cos(t) * 40);
    if (next === null) continue;
    last = next;
  }
  assert.ok(last > 300, `expected a full turn, got ${last}`);
  const end = endRotate(session, 1);
  assert.ok(end?.wasRotate);
  assert.equal(session.id, null);
});

test("6px move on an icon is a tap, not a rotate", () => {
  const session = createRotateSession();
  beginRotate(session, 1, 0, -124, { x: 0, y: 0 }, 0);
  assert.equal(moveRotate(session, 1, 4, -120), null);
  const end = endRotate(session, 1);
  assert.ok(end);
  assert.equal(end.wasRotate, false);
  assert.equal(end.rotation, 0);
});

test("clockDeg uses client coordinates relative to a cached centre", () => {
  assert.equal(Math.round(clockDeg(0, -10, 0, 0)), 0);
  assert.equal(Math.round(clockDeg(10, 0, 0, 0)), 90);
});

test("a 40° icon sweep accumulates 40° of rotation", () => {
  const session = createRotateSession();
  const r = 124;
  beginRotate(session, 1, 0, -r, { x: 0, y: 0 }, 0);
  const t = (40 * Math.PI) / 180;
  const next = moveRotate(session, 1, Math.sin(t) * r, -Math.cos(t) * r);
  assert.ok(next !== null);
  assert.ok(Math.abs(next! - 40) < 1, `expected ~40°, got ${next}`);
  const end = endRotate(session, 1);
  assert.ok(end?.wasRotate);
});

test("computed touch-action on the puck is none", () => {
  const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "radial.module.css"), "utf8");
  assert.match(css, /\.puck[\s\S]*?touch-action:\s*none/);
  assert.match(css, /\.petal[\s\S]*?touch-action:\s*none/);
  assert.match(css, /\.option[\s\S]*?touch-action:\s*none/);
  assert.doesNotMatch(css, /\.spinHit/);
});

test("overlay is a non-hit layer and host does not transition transform", () => {
  const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "radial.module.css"), "utf8");
  assert.match(css, /\.overlay[\s\S]*?pointer-events:\s*none/);
  const host = css.match(/\.host\s*\{[^}]+\}/);
  assert.ok(host);
  assert.doesNotMatch(host[0], /transition:/);
});
