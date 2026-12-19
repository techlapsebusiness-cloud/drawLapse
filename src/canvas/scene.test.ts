import assert from "node:assert/strict";
import test from "node:test";
import { commitName, defaultCanvasName, deserializeScene, emptyScene, exportBasename, SceneVersionError, serializeScene, strokePt, warmEncoding, type Scene } from "./scene.ts";

function sample(): Scene {
  return {
    version: 1,
    name: "Order platform",
    createdAt: 1734259200000,
    updatedAt: 1734259200000,
    items: [
      {
        type: "stroke",
        id: "a",
        pts: [strokePt(0.1, 0.2, 0.5, 0, Math.PI / 2), strokePt(10.123456789, -4.5, 0.75, 16.6, 1.1)],
        color: "#f0ece4",
        size: 3,
        style: "dash",
        opacity: 0.6,
        t0: 1734259200000,
        t1: 1734259200016.6,
      },
      { type: "stroke", id: "dot", pts: [strokePt(5, 5, 0.3, 0, 1.2)], color: "#6965db", size: 6, style: "solid", opacity: 1, t0: 1, t1: 1 },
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
  const at = Date.UTC(2026, 11, 18, 12);
  const empty = emptyScene(at);
  assert.equal(JSON.parse(serializeScene(empty)).version, 1);
  assert.equal(empty.name, defaultCanvasName(at));
  assert.match(empty.name, /^Canvas \d{1,2} [A-Z][a-z]{2}$/);
  assert.match(serializeScene(sample()), /^\{"version":1,/);
});

test("loading another version is refused with a SceneVersionError", () => {
  const json = serializeScene(sample()).replace('"version":1', '"version":2');
  assert.throws(() => deserializeScene(json), SceneVersionError);
  assert.throws(() => deserializeScene('{"items":[]}'), SceneVersionError);
});

test("cached item encoding gives the same bytes as encoding the whole scene at once", () => {
  const scene = sample();
  const plain = JSON.stringify({
    version: 1,
    name: scene.name,
    createdAt: scene.createdAt,
    updatedAt: scene.updatedAt,
    items: scene.items.map((s) => ({
      type: s.type,
      id: s.id,
      pts: s.pts.map((p) => [p.x, p.y, p.p, p.t, p.alt]),
      color: s.color,
      size: s.size,
      style: s.style,
      opacity: s.opacity,
      t0: s.t0,
      t1: s.t1,
    })),
    viewport: scene.viewport,
  });
  assert.equal(serializeScene(scene), plain);
  scene.viewport = { x: 1, y: 2, zoom: 3 };
  assert.match(serializeScene(scene), /"viewport":\{"x":1,"y":2,"zoom":3\}\}$/);
  const fixed = emptyScene(Date.UTC(2026, 11, 18, 12));
  assert.equal(
    serializeScene(fixed),
    `{"version":1,"name":${JSON.stringify(fixed.name)},"createdAt":${fixed.createdAt},"updatedAt":${fixed.updatedAt},"items":[],"viewport":{"x":0,"y":0,"zoom":1}}`,
  );
});

test("warmEncoding stops when out of time and resumes where it left off", () => {
  const scene = sample();
  let budget = 1;
  assert.equal(warmEncoding(scene.items, () => budget-- > 0), false);
  assert.equal(warmEncoding(scene.items, () => true), true);
  assert.equal(serializeScene(scene), serializeScene(deserializeScene(serializeScene(scene))));
});

test("a single-point stroke survives the round trip", () => {
  const back = deserializeScene(serializeScene(sample()));
  assert.equal(back.items[1]?.pts.length, 1);
});

test("strokes saved before styles existed load as solid at full opacity", () => {
  const old = '{"version":1,"items":[{"type":"stroke","id":"o","pts":[[1,2,0.5,0,1.5]],"color":"#fff","size":2,"t0":0,"t1":0}],"viewport":{"x":0,"y":0,"zoom":1}}';
  const item = deserializeScene(old).items[0]!;
  assert.equal(item.style, "solid");
  assert.equal(item.opacity, 1);
});

test("an unknown style or an out-of-range opacity is refused", () => {
  const bad = (extra: string): string =>
    `{"version":1,"items":[{"type":"stroke","id":"o","pts":[[1,2,0.5,0,1.5]],"color":"#fff","size":2,${extra},"t0":0,"t1":0}],"viewport":{"x":0,"y":0,"zoom":1}}`;
  assert.throws(() => deserializeScene(bad('"style":"wavy"')));
  assert.throws(() => deserializeScene(bad('"opacity":0')));
  assert.throws(() => deserializeScene(bad('"opacity":1.5')));
});

test("a scene saved before names existed loads with a date name", () => {
  const old = '{"version":1,"items":[],"viewport":{"x":0,"y":0,"zoom":1}}';
  const scene = deserializeScene(old);
  assert.equal(scene.name, defaultCanvasName(scene.createdAt));
  assert.equal(scene.updatedAt, scene.createdAt);
});

test("a node and an edge round-trip at version 1, and a bad kind is refused", () => {
  const at = 1734259200000;
  const scene: Scene = {
    version: 1,
    name: "Order platform",
    createdAt: at,
    updatedAt: at,
    items: [
      { type: "node", id: "n1", x: 80, y: 120, kind: "compute", icon: "server", title: "API", detail: "go · 6 pods" },
      { type: "node", id: "n2", x: 400, y: 260, kind: "basic", icon: null, title: "Plain box", detail: "" },
      { type: "edge", id: "e1", from: "n1", to: "n2", fromSide: null, toSide: null, style: "sync", label: "https" },
    ],
    viewport: { x: 0, y: 0, zoom: 1 },
  };
  const json = serializeScene(scene);
  assert.equal(JSON.parse(json).version, 1);
  assert.equal(serializeScene(deserializeScene(json)), json);
  assert.deepEqual(deserializeScene(json), scene);
  const legacy = json.replace(',"fromSide":null,"toSide":null', "");
  const loaded = deserializeScene(legacy).items.find((item) => item.type === "edge");
  assert.equal(loaded?.type === "edge" && loaded.fromSide, null);
  assert.equal(loaded?.type === "edge" && loaded.toSide, null);
  const bad = json.replace('"kind":"compute"', '"kind":"widget"');
  assert.throws(() => deserializeScene(bad));
  const old = '{"version":1,"items":[{"type":"stroke","id":"o","pts":[[1,2,0.5,0,1.5]],"color":"#fff","size":2,"t0":0,"t1":0}],"viewport":{"x":0,"y":0,"zoom":1}}';
  assert.equal(deserializeScene(old).items[0]?.type, "stroke");
});

test("a blank rename reverts to the date, and the export name is a slug plus the date", () => {
  const at = Date.UTC(2026, 11, 18, 12);
  const d = new Date(at);
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const date = `${d.getDate()}-${months[d.getMonth()]}`;
  assert.equal(commitName("  Order platform  ", at), "Order platform");
  assert.equal(commitName("   ", at), defaultCanvasName(at));
  assert.equal(commitName("x".repeat(90), at).length, 80);
  assert.equal(exportBasename("Order platform", at), `order-platform-${date}`);
  assert.equal(exportBasename(defaultCanvasName(at), at), defaultCanvasName(at).toLowerCase().replace(/ /g, "-"));
});
