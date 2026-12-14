import assert from "node:assert/strict";
import { test } from "node:test";
import {
  GAP_INTERPOLATE_PX,
  MIN_INK_SAMPLE_PX,
  SAMPLE_DEDUP_PX,
  coalescedSamples,
  interpolateScreenGaps,
  isAppleTouchDevice,
  isStylusTouch,
  readStylusForce,
  shouldFeedTouchSample,
  shouldSkipDuplicateSample,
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

test("ink keeps a sample once it is 0.18px from the last one", () => {
  assert.equal(MIN_INK_SAMPLE_PX, 0.18);
  assert.equal(SAMPLE_DEDUP_PX, MIN_INK_SAMPLE_PX);
  assert.equal(shouldSkipDuplicateSample(0, 0, 0.17, 0), true);
  assert.equal(shouldSkipDuplicateSample(0, 0, 0.18, 0), false);
});

test("every coalesced sample is returned, not only the last", () => {
  const first = { id: 1 };
  const second = { id: 2 };
  const event = { id: 0, getCoalescedEvents: () => [first, second] };
  assert.deepEqual(coalescedSamples(event), [first, second]);
  const lone = { id: 9, getCoalescedEvents: () => [] as { id: number }[] };
  assert.deepEqual(coalescedSamples(lone), [lone]);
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
