import assert from "node:assert/strict";
import test from "node:test";
import { altitudeFromTilt, azimuthFromTilt, readAltitude, tiltFromAltitude, UPRIGHT } from "./tilt.ts";

const close = (a: number, b: number, eps = 1e-9): void => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test("no tilt is upright", () => {
  close(altitudeFromTilt(0, 0), UPRIGHT);
});

test("tiltX/tiltY → altitude/azimuth → tiltX/tiltY round-trips", () => {
  for (const [tx, ty] of [
    [30, 0],
    [0, -45],
    [20, 35],
    [-60, 10],
  ] as const) {
    const back = tiltFromAltitude(altitudeFromTilt(tx, ty), azimuthFromTilt(tx, ty));
    close(back.tiltX, tx, 1e-6);
    close(back.tiltY, ty, 1e-6);
  }
});

test("the dual path: tiltX/tiltY when present, else altitudeAngle, else upright", () => {
  close(readAltitude({ pointerType: "pen", tiltX: 45, tiltY: 0, altitudeAngle: 0.2 }), Math.PI / 4);
  close(readAltitude({ pointerType: "pen", tiltX: 0, tiltY: 0, altitudeAngle: 0.7 }), 0.7);
  close(readAltitude({ pointerType: "pen" }), UPRIGHT);
});

test("mouse and touch never tilt", () => {
  close(readAltitude({ pointerType: "mouse", tiltX: 40, tiltY: 0 }), UPRIGHT);
  close(readAltitude({ pointerType: "touch", altitudeAngle: 0.3 }), UPRIGHT);
});
