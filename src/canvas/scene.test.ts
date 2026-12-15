import assert from "node:assert/strict";
import test from "node:test";
import { deserializeScene, emptyScene, SceneVersionError, serializeScene, strokePt, type Scene } from "./scene.ts";

function sample(): Scene {
  return {
    version: 1,
    items: [
      {
        type: "stroke",
        id: "a",
        pts: [strokePt(0.1, 0.2, 0.5, 0, Math.PI / 2), strokePt(10.123456789, -4.5, 0.75, 16.6, 1.1)],
        color: "#f0ece4",
        size: 3,
        t0: 1734259200000,
        t1: 1734259200016.6,
      },
      { type: "stroke", id: "dot", pts: [strokePt(5, 5, 0.3, 0, 1.2)], color: "#6965db", size: 6, t0: 1, t1: 1 },
    ],
    viewport: { x: -120.5, y: 33.25, zoom: 2.5 },
  };
}

test("scene serialize → deserialize is deep equal", () => {
  const scene = sample();
  const back = deserializeScene(serializeScene(scene));
  assert.deepEqual(back, scene);
});

test("re-serializing a loaded scene gives identical bytes", () => {
  const json = serializeScene(sample());
  assert.equal(serializeScene(deserializeScene(json)), json);
});

test("every saved scene carries version 1, including an empty one", () => {
  assert.equal(JSON.parse(serializeScene(emptyScene())).version, 1);
  assert.match(serializeScene(sample()), /^\{"version":1,/);
});

test("loading another version is refused with a SceneVersionError", () => {
  const json = serializeScene(sample()).replace('"version":1', '"version":2');
  assert.throws(() => deserializeScene(json), SceneVersionError);
  assert.throws(() => deserializeScene('{"items":[]}'), SceneVersionError);
});

test("a single-point stroke survives the round trip", () => {
  const back = deserializeScene(serializeScene(sample()));
  assert.equal(back.items[1]?.pts.length, 1);
});
