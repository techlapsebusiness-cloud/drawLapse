import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { loadBenchmarkScene, measureHits, measureSpatial } from "./bench.ts";
import { scene } from "./scene.ts";

describe("benchmark scene", () => {
  it("builds the scale scene and hit tests stay finite", () => {
    loadBenchmarkScene({ shapes: 120, strokes: 200, connectors: 40 });
    assert.equal(scene.shapes.length, 120);
    assert.equal(scene.strokes.length, 200);
    assert.equal(scene.connectors.length, 40);
    const hits = measureHits(20);
    assert.ok(hits.ms < 250);
    assert.ok(measureSpatial(20) < 250);
  });
});
