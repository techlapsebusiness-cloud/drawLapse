import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BLOOM_SPRING,
  SNAP_SPRING,
  dampingRatio,
  integrateSpring,
  springEasing,
  springProgress,
} from "./springs.ts";

test("bloom damping ratio is ≈ 0.63", () => {
  const z = dampingRatio(BLOOM_SPRING.stiffness, BLOOM_SPRING.damping, BLOOM_SPRING.mass);
  assert.ok(Math.abs(z - 0.63) < 0.01, `ζ=${z}`);
});

test("bloom overshoot is ≈ 7.6%", () => {
  const sim = integrateSpring(BLOOM_SPRING.stiffness, BLOOM_SPRING.damping, BLOOM_SPRING.mass);
  const minX = Math.min(...sim.x);
  const overshoot = -minX;
  assert.ok(overshoot > 0, "underdamped spring must overshoot");
  assert.ok(Math.abs(overshoot - 0.076) < 0.004, `overshoot=${(overshoot * 100).toFixed(2)}%`);
  const { progress } = springProgress(BLOOM_SPRING.stiffness, BLOOM_SPRING.damping, BLOOM_SPRING.mass);
  const peak = Math.max(...progress);
  assert.ok(Math.abs(peak - 1 - 0.076) < 0.006, `linear peak=${peak}`);
});

test("bloom CSS duration is ≈ 310ms (2% settle)", () => {
  const { durationMs, easing } = springEasing(
    BLOOM_SPRING.stiffness,
    BLOOM_SPRING.damping,
    BLOOM_SPRING.mass,
  );
  assert.ok(Math.abs(durationMs - 310) < 30, `durationMs=${durationMs}`);
  assert.match(easing, /^linear\(-?\d/);
  assert.ok(easing.startsWith("linear(0"));
  assert.ok(easing.endsWith("1)"));
  assert.equal((easing.match(/,/g) ?? []).length, 47);
});

test("snap spring is shorter than bloom", () => {
  const bloom = springEasing(BLOOM_SPRING.stiffness, BLOOM_SPRING.damping, BLOOM_SPRING.mass);
  const snap = springEasing(SNAP_SPRING.stiffness, SNAP_SPRING.damping, SNAP_SPRING.mass);
  assert.ok(snap.durationMs < bloom.durationMs, `${snap.durationMs} !< ${bloom.durationMs}`);
  const z = dampingRatio(SNAP_SPRING.stiffness, SNAP_SPRING.damping, SNAP_SPRING.mass);
  assert.ok(z > 0.6 && z < 0.8, `snap ζ=${z}`);
});

test("easing samples start at 0 and end at 1", () => {
  const { progress, durationMs } = springProgress(420, 26, 1, 48);
  assert.equal(progress[0], 0);
  assert.equal(progress[progress.length - 1], 1);
  assert.equal(progress.length, 48);
  assert.ok(durationMs > 0);
});
