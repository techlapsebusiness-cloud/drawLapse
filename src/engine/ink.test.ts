import assert from "node:assert/strict";
import { test } from "node:test";
import {
  GAP_INTERPOLATE_PX,
  interpolateScreenGaps,
  isAppleTouchDevice,
  isStylusTouch,
  readStylusForce,
  shouldFeedTouchSample,
  shouldSkipDuplicateSample,
  stabilizerConfig,
} from "./inkCapture.ts";

test("Apple touch device includes iPad desktop mode", () => {
  assert.equal(isAppleTouchDevice({ userAgent: "Mozilla/5.0 (iPad; CPU OS 18_0)", maxTouchPoints: 5 }), true);
  assert.equal(
    isAppleTouchDevice({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", maxTouchPoints: 5 }),
    true,
  );
  assert.equal(
    isAppleTouchDevice({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", maxTouchPoints: 0 }),
    false,
  );
  assert.equal(
    isAppleTouchDevice({ userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8)", maxTouchPoints: 10 }),
    false,
  );
});

test("stylus force maps like pen pressure", () => {
  assert.equal(readStylusForce(undefined), 0.5);
  assert.equal(readStylusForce(0), 0.5);
  assert.equal(readStylusForce(0.8), 0.8);
  assert.equal(readStylusForce(2), 1);
});

test("only stylus (or typeless Pencil) feeds the high-rate path", () => {
  assert.equal(isStylusTouch({ touchType: "stylus" }), true);
  assert.equal(isStylusTouch({ touchType: "direct" }), false);
  assert.equal(
    shouldFeedTouchSample({ touchType: "stylus" }, { appleDevice: true, penDrawing: false }),
    true,
  );
  assert.equal(
    shouldFeedTouchSample({ touchType: "direct" }, { appleDevice: true, penDrawing: true }),
    false,
  );
  assert.equal(
    shouldFeedTouchSample({}, { appleDevice: true, penDrawing: true }),
    true,
  );
  assert.equal(
    shouldFeedTouchSample({}, { appleDevice: false, penDrawing: true }),
    false,
  );
});

test("dedup skips a pointer sample sitting on the last touch sample", () => {
  assert.equal(shouldSkipDuplicateSample(10, 10, 10.2, 10.1), true);
  assert.equal(shouldSkipDuplicateSample(10, 10, 12, 10), false);
});

test("large screen gaps insert Catmull-Rom in-betweens", () => {
  const last = { sx: 0, sy: 0, p: 0.4, t: 0 };
  const next = { sx: 24, sy: 0, p: 0.8, t: 16 };
  const extras = interpolateScreenGaps(null, last, next);
  assert.ok(extras.length >= 1, `expected in-betweens, got ${extras.length}`);
  assert.ok(extras.every((p) => p.sx > 0 && p.sx < 24));
  const tight = interpolateScreenGaps(null, last, { ...next, sx: GAP_INTERPOLATE_PX });
  assert.equal(tight.length, 0);
});

test("pen One-Euro is gentler than Very smooth at Sharp/Normal", () => {
  const sharp = stabilizerConfig(0);
  const very = stabilizerConfig(2);
  assert.ok(sharp.minCutoff > very.minCutoff);
  assert.ok(sharp.beta < very.beta);
});
