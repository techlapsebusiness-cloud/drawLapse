import assert from "node:assert/strict";
import test from "node:test";
import { backgroundFor, patternTile } from "../canvas/background.ts";
import { DEFAULTS, KEYS, NEUTRALS, PALETTE, encodeSetting, normalizeHex, pushRecent, readSettings, stepSize, type Settings } from "./settings.ts";

const from = (map: Record<string, string>) => (k: string): string | null => map[k] ?? null;

test("an empty store gives the defaults", () => {
  assert.deepEqual(readSettings(from({})), DEFAULTS);
});

test("every key is the spec's", () => {
  assert.deepEqual(Object.values(KEYS).sort(), [
    "ic-canvas-contrast",
    "ic-canvas-gap",
    "ic-canvas-pattern",
    "ic-canvas-snap",
    "ic-finger-draws",
    "ic-pen-color",
    "ic-pen-opacity",
    "ic-pen-recent",
    "ic-pen-size",
    "ic-pen-style",
    "ic-theme",
  ]);
});

test("stored values survive a write → read round trip", () => {
  const s: Settings = {
    penStyle: "dashdot",
    penSize: 12,
    penColor: "#3b72e0",
    penOpacity: 0.4,
    recent: ["#3b72e0", "#ffffff"],
    bgPattern: "grid",
    bgGap: 32,
    bgContrast: 0.75,
    snap: "off",
    fingerDraws: "on",
    theme: "paper",
  };
  const store: Record<string, string> = {};
  for (const key of Object.keys(KEYS) as (keyof Settings)[]) store[KEYS[key]] = encodeSetting(key, s[key] as never);
  assert.deepEqual(readSettings(from(store)), s);
});

test("a value outside the allowed cells falls back per key", () => {
  const got = readSettings(
    from({
      "ic-pen-style": "wavy",
      "ic-pen-size": "7",
      "ic-pen-color": "red",
      "ic-pen-opacity": "0.5",
      "ic-pen-recent": "{not json",
      "ic-canvas-gap": "22",
      "ic-finger-draws": "sometimes",
      "ic-theme": "sepia",
    }),
  );
  assert.deepEqual(got, { ...DEFAULTS, bgGap: 22 });
  assert.deepEqual(readSettings(from({ "ic-pen-recent": '["#ABCDEF", 3, "#123456"]' })).recent, ["#123456"]);
});

test("recent colours: most recent first, unique, at most eight", () => {
  let r: string[] = [];
  for (const c of NEUTRALS) r = pushRecent(r, c);
  r = pushRecent(r, "#e5484d");
  assert.equal(r.length, 8);
  assert.equal(r[0], "#e5484d");
  r = pushRecent(r, NEUTRALS[5]!);
  assert.equal(r[0], NEUTRALS[5]);
  assert.equal(new Set(r).size, r.length);
});

test("the palette is eight hues by three shades, all distinct", () => {
  assert.equal(PALETTE.length, 3);
  for (const row of PALETTE) assert.equal(row.length, 8);
  assert.equal(NEUTRALS.length, 8);
  const all = [...PALETTE.flat(), ...NEUTRALS];
  assert.equal(new Set(all).size, all.length);
});

test("hex input accepts #rgb, #rrggbb, without the hash, any case", () => {
  assert.equal(normalizeHex("#ABC"), "#aabbcc");
  assert.equal(normalizeHex("3b72e0"), "#3b72e0");
  assert.equal(normalizeHex(" #3B72E0 "), "#3b72e0");
  assert.equal(normalizeHex("#12345"), null);
  assert.equal(normalizeHex("blue"), null);
});

test("[ and ] step through the size cells and stop at the ends", () => {
  assert.equal(stepSize(3, 1), 5);
  assert.equal(stepSize(3, -1), 1.5);
  assert.equal(stepSize(1.5, -1), 1.5);
  assert.equal(stepSize(18, 1), 18);
});

test("the background is anchored to world space and doubles its spacing instead of crowding", () => {
  assert.equal(backgroundFor("none", 22, 0.5, "#ffffff", { x: 0, y: 0, zoom: 1 }).image, "none");
  const near = backgroundFor("grid", 22, 0.5, "#ffffff", { x: 10, y: -4, zoom: 2 });
  assert.equal(near.size, "44.00px 44.00px");
  assert.equal(near.position, "-20.00px 8.00px");
  const far = backgroundFor("grid", 14, 0.5, "#ffffff", { x: 0, y: 0, zoom: 0.1 });
  assert.equal(far.size, "11.20px 11.20px");
  assert.match(patternTile("dots", 20, "#fff"), /^url\("data:image\/svg\+xml,/);
});
