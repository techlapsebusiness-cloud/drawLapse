import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const g = globalThis as Record<string, unknown>;
g.window ??= { innerHeight: 900, matchMedia: () => ({ matches: false }) };

const { GRID_STEP, GUIDE_COLOR, gridStep } = await import("./theme.ts");
const { DEFAULT_VIDEO, clampVideoSettings } = await import("./exportVideo.ts");
const { SNAP_GRID } = await import("./snap.ts");

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), "utf8");

test("proj-26: the board grid draws at GRID_STEP 48 and doubles when zoomed out", () => {
  assert.equal(GRID_STEP, 48);
  assert.equal(gridStep(1), GRID_STEP);
  assert.equal(gridStep(0.8), GRID_STEP);
  assert.equal(gridStep(0.5), GRID_STEP * 2);
  assert.equal(SNAP_GRID, 8);
  assert.match(read("./render.ts"), /const step = gridStep\(camera\.scale\);/);
});

test("proj-22: Pro video starts at 6s, 1080p, theme background", () => {
  assert.equal(DEFAULT_VIDEO.durationSec, 6);
  assert.equal(DEFAULT_VIDEO.size, "1080p");
  assert.equal(DEFAULT_VIDEO.background, "theme");
  const pro = clampVideoSettings(DEFAULT_VIDEO, true);
  assert.equal(pro.durationSec, 6);
  assert.equal(pro.size, "1080p");
  assert.equal(pro.background, "theme");
  assert.equal(pro.watermark, false);
});

test("proj-22: Free video stays at 4s, 720p, watermarked", () => {
  const free = clampVideoSettings(DEFAULT_VIDEO, false);
  assert.equal(free.durationSec, 4);
  assert.equal(free.size, "720p");
  assert.equal(free.watermark, true);
});

test("res-10: snap guides use the single accent", () => {
  assert.equal(GUIDE_COLOR, "#6965db");
  assert.match(read("../index.css"), /--accent: #6965db;/);
});

test("proj-05: the node border strokes with STROKE_NODE", () => {
  const src = read("./archIcons.ts");
  assert.match(src, /ctx\.lineWidth = STROKE_NODE;/);
  assert.doesNotMatch(src, /ctx\.lineWidth = 1;/);
});

test("mech-01: the laser trail does not streamline input", () => {
  const src = read("./laser.ts");
  assert.match(src, /streamline: 0,/);
  assert.doesNotMatch(src, /streamline: 0\.\d/);
});
