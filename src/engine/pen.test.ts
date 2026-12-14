import assert from "node:assert/strict";
import test from "node:test";
import { persistPaper, readStoredPaper } from "./theme.ts";
import { readTilt } from "./tilt.ts";
import {
  PEN,
  PRESSURE_FLOOR,
  penStrokeOptions,
  penWidth,
  predictedTipPoints,
  pressureCurve,
  speedTaper,
} from "./pen.ts";
import type { Point } from "./types.ts";

test("pressure smoothstep keeps a floor and reaches full pressure", () => {
  assert.equal(pressureCurve(0), PRESSURE_FLOOR);
  assert.equal(pressureCurve(1), 1);
  const mid = pressureCurve(0.5);
  assert.ok(mid > PRESSURE_FLOOR && mid < 1);
  assert.ok(pressureCurve(0.2) < pressureCurve(0.8));
});

test("speed thins and tilt widens, and tilt can be switched off", () => {
  const slow: Point[] = [
    { x: 0, y: 0, p: 1, t: 0 },
    { x: 1, y: 0, p: 1, t: 100 },
  ];
  const fast: Point[] = [
    { x: 0, y: 0, p: 1, t: 0 },
    { x: 32, y: 0, p: 1, t: 10 },
  ];
  assert.ok(penWidth(fast, 1, false) < penWidth(slow, 1, false));
  assert.ok(Math.abs(speedTaper(3.2) - (1 - PEN.speed)) < 1e-9);
  assert.ok(penWidth(fast, 1, false) >= PRESSURE_FLOOR);

  const upright: Point[] = [{ x: 0, y: 0, p: 0.5, t: 0, alt: Math.PI / 2 }];
  const flat: Point[] = [{ x: 0, y: 0, p: 0.5, t: 0, alt: 0 }];
  assert.ok(penWidth(flat, 0, true) > penWidth(upright, 0, true));
  assert.equal(penWidth(flat, 0, false), penWidth(upright, 0, false));
});

test("pen outline uses the fixed taper and no positional filter", () => {
  const opts = penStrokeOptions(8, 100, true, true);
  assert.equal(opts.thinning, PEN.thinning);
  assert.equal(opts.smoothing, 0);
  assert.equal(opts.streamline, 0);
  assert.equal(opts.start.taper, PEN.taperIn);
  assert.equal(opts.end.taper, PEN.taperOut);
  assert.equal(opts.simulatePressure, false);
});

test("a predicted tip is a new list and does not extend the stroke", () => {
  const real: Point[] = [{ x: 1, y: 2, p: 0.4, t: 0 }];
  const predicted: Point[] = [{ x: 4, y: 2, p: 0.4, t: 8 }];
  const tip = predictedTipPoints(real, predicted);
  assert.deepEqual(tip, [real[0], predicted[0]]);
  assert.equal(real.length, 1);
  assert.notEqual(tip, predicted);
  assert.equal(predictedTipPoints(real, []), null);
});

test("theme is stored as ic-theme and still reads a legacy ic-paper value", () => {
  const mem = new Map<string, string>();
  const previous = globalThis.localStorage;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => mem.get(key) ?? null,
      setItem: (key: string, value: string) => {
        mem.set(key, value);
      },
      removeItem: (key: string) => {
        mem.delete(key);
      },
    },
  });
  try {
    assert.equal(readStoredPaper(), "night");
    localStorage.setItem("ic-paper", "cream");
    assert.equal(readStoredPaper(), "cream");
    persistPaper("paper");
    assert.equal(localStorage.getItem("ic-theme"), "paper");
    localStorage.removeItem("ic-paper");
    assert.equal(readStoredPaper(), "paper");
  } finally {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: previous });
  }
});

test("Safari altitude with empty tilt still yields a tilt, and Chrome tilt yields an altitude", () => {
  const safari = readTilt({
    tiltX: 0,
    tiltY: 0,
    altitudeAngle: Math.PI / 6,
    azimuthAngle: 0,
  } as PointerEvent);
  assert.ok(Math.abs(safari.tiltX) > 1);

  const chrome = readTilt({
    tiltX: 60,
    tiltY: 0,
    altitudeAngle: 0,
    azimuthAngle: 0,
  } as PointerEvent);
  assert.ok(chrome.altitude < Math.PI / 2 - 0.2);
  assert.ok(chrome.altitude > 0);
});
