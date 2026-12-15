import assert from "node:assert/strict";
import test from "node:test";
import { clampZoom, panBy, screenPt, toScreen, toWorld, worldPt, zoomAt, ZOOM_MAX, ZOOM_MIN, type Viewport } from "./coords.ts";

const ZOOMS = [0.1, 0.25, 0.5, 1, 2, 4, 8];
const close = (a: number, b: number, msg: string): void => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} vs ${b}`);

test("toWorld and toScreen round-trip at every zoom level", () => {
  for (const zoom of ZOOMS) {
    const v: Viewport = { x: -137.25, y: 912.5, zoom };
    for (const [x, y] of [[0, 0], [1, 1], [640.5, 360.25], [-20, 3000]] as const) {
      const back = toScreen(toWorld(screenPt(x, y), v), v);
      close(back.x, x, `screen x at ${zoom}`);
      close(back.y, y, `screen y at ${zoom}`);
      const w = worldPt(x, y);
      const again = toWorld(toScreen(w, v), v);
      close(again.x, x, `world x at ${zoom}`);
      close(again.y, y, `world y at ${zoom}`);
    }
  }
});

test("the screen origin maps to the viewport's world corner, scaled by zoom", () => {
  const v: Viewport = { x: 100, y: 50, zoom: 4 };
  assert.deepEqual({ ...toWorld(screenPt(0, 0), v) }, { x: 100, y: 50 });
  assert.deepEqual({ ...toWorld(screenPt(40, 8), v) }, { x: 110, y: 52 });
});

test("zoom anchors at the pointer, not the viewport centre", () => {
  const v: Viewport = { x: 10, y: -30, zoom: 1 };
  const anchor = screenPt(212, 97);
  const before = toWorld(anchor, v);
  for (const zoom of ZOOMS) {
    const next = zoomAt(v, anchor, zoom);
    const after = toWorld(anchor, next);
    close(after.x, before.x, `anchor x at ${zoom}`);
    close(after.y, before.y, `anchor y at ${zoom}`);
  }
});

test("zoom clamps to 10%–800%", () => {
  assert.equal(clampZoom(0.01), ZOOM_MIN);
  assert.equal(clampZoom(50), ZOOM_MAX);
  assert.equal(ZOOM_MIN, 0.1);
  assert.equal(ZOOM_MAX, 8);
  assert.equal(zoomAt({ x: 0, y: 0, zoom: 1 }, screenPt(0, 0), 20).zoom, 8);
});

test("panning moves the world under the pointer by the screen delta", () => {
  const v: Viewport = { x: 0, y: 0, zoom: 2 };
  const p = screenPt(50, 50);
  const w = toWorld(p, v);
  const moved = panBy(v, 30, -10);
  const s = toScreen(w, moved);
  close(s.x, 80, "x");
  close(s.y, 40, "y");
});
