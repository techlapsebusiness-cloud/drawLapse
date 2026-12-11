import assert from "node:assert/strict";
import { test } from "node:test";
import { alignSelection, distributeSelection } from "./align.ts";
import { cameraForBox, easeCameraTo } from "./camera.ts";
import { DEFAULT_EXPORT } from "./export.ts";
import { sceneToSvg } from "./exportSvg.ts";
import { isLocked, opacityOf, stepOf } from "./element.ts";
import { canGroup, groupSelection, ungroupSelection } from "./groups.ts";
import { hitTestShapes } from "./hit.ts";
import { pushOp, resetHistory, undo } from "./history.ts";
import { splitStrokeAt } from "./ink.ts";
import { bringToFront, sendToBack } from "./layout.ts";
import { scene } from "./scene.ts";
import {
  applyEndpoint,
  applyStyleToSelection,
  boxFromHandle,
  handleAnchor,
  handleAt,
  pasteFromPayload,
  pasteItems,
  pasteTextAsShape,
  selectAll,
  setSelection,
  snapshotSelection,
  toggleLockSelection,
  translateSelection,
} from "./selection.ts";
import { maxStep, setStepProgress, stepAlpha, stepVisible } from "./steps.ts";
import type { Connector, RectShape, Stroke } from "./types.ts";

function rect(id: string, x: number, y = 0, extra: Partial<RectShape> = {}): RectShape {
  return {
    id,
    kind: "rect",
    x,
    y,
    w: 80,
    h: 60,
    color: "#f0ece4",
    size: 4,
    bbox: [x, y, x + 80, y + 60],
    ...extra,
  };
}

function stroke(id: string, x0: number, x1: number): Stroke {
  const points = [
    { x: x0, y: 10, p: 0.5 },
    { x: (x0 + x1) / 2, y: 10, p: 0.5 },
    { x: x1, y: 10, p: 0.5 },
  ];
  return { id, color: "#f0ece4", size: 8, points, bbox: [x0, 6, x1, 14] };
}

function reset(): void {
  resetHistory();
  scene.shapes = [];
  scene.strokes = [];
  scene.connectors = [];
  scene.selectedIds = [];
  scene.camera = { x: 0, y: 0, scale: 1 };
  scene.editingId = null;
  setStepProgress(1);
}

test("opacity / lock / step helpers treat missing fields as unlocked, opaque, always-on", () => {
  const shape = rect("a", 0);
  assert.equal(opacityOf(shape), 1);
  assert.equal(isLocked(shape), false);
  assert.equal(stepOf(shape), 0);
  shape.opacity = 0.4;
  shape.locked = true;
  shape.step = 2.9;
  assert.equal(opacityOf(shape), 0.4);
  assert.equal(isLocked(shape), true);
  assert.equal(stepOf(shape), 2);
});

test("lock blocks translate, unlock restores movement", () => {
  reset();
  scene.shapes = [rect("a", 10)];
  setSelection(["a"]);
  toggleLockSelection();
  assert.equal(scene.shapes[0]?.locked, true);
  translateSelection(40, 0);
  assert.equal(scene.shapes[0] && "x" in scene.shapes[0] ? scene.shapes[0].x : null, 10);
  toggleLockSelection();
  assert.equal(scene.shapes[0]?.locked, undefined);
  translateSelection(40, 0);
  assert.equal(scene.shapes[0] && "x" in scene.shapes[0] ? scene.shapes[0].x : null, 50);
});

test("a locked shape under the pointer is not hit-tested, so click-select cannot unlock it", () => {
  reset();
  scene.shapes = [rect("a", 0, 0, { locked: true })];
  scene.strokes = [];
  scene.connectors = [];
  const hit = hitTestShapes(scene.shapes, 20, 20);
  assert.equal(hit, -1);
  selectAll();
  assert.deepEqual(scene.selectedIds, ["a"]);
});

test("applyStyle writes opacity, solid fill, step, flow, and pulse", () => {
  reset();
  scene.shapes = [rect("a", 0), { ...rect("hex", 200), kind: "stamp", stamp: "hex" }];
  scene.connectors = [
    { id: "c1", start: { x: 0, y: 0 }, end: { x: 80, y: 0 }, color: "#f0ece4", size: 4 },
  ];
  setSelection(["a"]);
  applyStyleToSelection({ opacity: 0.5, fill: "solid", fillColor: "#ff0000", step: 2 });
  const a = scene.shapes[0];
  assert.equal(a?.opacity, 0.5);
  assert.equal(a?.fill, "solid");
  assert.equal(a?.fillColor, "#ff0000");
  assert.equal(a?.step, 2);
  setSelection(["hex"]);
  applyStyleToSelection({ pulse: { enabled: false, hz: 1.2 } });
  assert.equal(scene.shapes[1]?.pulse?.enabled, false);
  assert.equal(scene.shapes[1]?.pulse?.hz, 1.2);
  setSelection(["c1"]);
  applyStyleToSelection({ flow: { reverse: true, speed: 2 } });
  assert.equal(scene.connectors[0]?.flow?.reverse, true);
  assert.equal(scene.connectors[0]?.flow?.speed, 2);
});

test("group, ungroup, and canGroup gate a single item", () => {
  reset();
  scene.shapes = [rect("a", 0), rect("b", 120)];
  setSelection(["a", "b"]);
  assert.equal(canGroup(), true);
  assert.equal(groupSelection(), true);
  const gid = scene.shapes[0]?.groupIds?.[0];
  assert.ok(gid);
  assert.equal(scene.shapes[1]?.groupIds?.[0], gid);
  assert.equal(ungroupSelection(), true);
  assert.equal(scene.shapes[0]?.groupIds, undefined);
});

test("cut then paste keeps the copied items in the same group", () => {
  reset();
  scene.shapes = [rect("a", 0), rect("b", 120)];
  setSelection(["a", "b"]);
  assert.equal(groupSelection(), true);
  const items = snapshotSelection();
  scene.shapes = [];
  scene.selectedIds = [];
  assert.equal(pasteItems(items), true);
  const groups = scene.shapes.map((s) => s.groupIds?.[0]);
  assert.ok(groups[0], "pasted shapes should still carry a group id");
  assert.equal(groups[0], groups[1]);
});

test("pasteFromPayload restores shapes from clipboard JSON", () => {
  reset();
  const raw = JSON.stringify({
    v: 1,
    items: [
      { bucket: "shapes", value: rect("src-a", 0) },
      { bucket: "shapes", value: rect("src-b", 120) },
    ],
  });
  assert.equal(pasteFromPayload(raw), true);
  assert.equal(scene.shapes.length, 2);
  assert.notEqual(scene.shapes[0]?.id, "src-a");
  assert.ok(scene.shapes[0] && "x" in scene.shapes[0] && scene.shapes[0].x >= 28);
});

test("pasteTextAsShape plants a text card at the camera center", () => {
  reset();
  assert.equal(pasteTextAsShape("  hello board  "), true);
  assert.equal(scene.shapes[0]?.kind, "text");
  assert.equal(scene.shapes[0]?.text, "hello board");
});

test("align left and distribute x still park boxes on the hull", () => {
  reset();
  scene.shapes = [rect("a", 10, 0), rect("b", 80, 30)];
  setSelection(["a", "b"]);
  assert.equal(alignSelection("x", "start"), true);
  assert.equal(scene.shapes[0] && "x" in scene.shapes[0] ? scene.shapes[0].x : null, 10);
  assert.equal(scene.shapes[1] && "x" in scene.shapes[1] ? scene.shapes[1].x : null, 10);
  scene.shapes = [rect("a", 0, 0), rect("b", 50, 0), rect("c", 200, 0)];
  setSelection(["a", "b", "c"]);
  assert.equal(distributeSelection("x"), true);
  const mid = scene.shapes.find((s) => s.id === "b");
  assert.ok(mid && "x" in mid && Math.abs(mid.x - 100) < 0.5);
});

test("bringToFront / sendToBack move selected shapes to the array edges", () => {
  reset();
  scene.shapes = [rect("a", 0), rect("b", 100), rect("c", 200)];
  setSelection(["a"]);
  bringToFront();
  assert.deepEqual(scene.shapes.map((s) => s.id), ["b", "c", "a"]);
  sendToBack();
  assert.deepEqual(scene.shapes.map((s) => s.id), ["a", "b", "c"]);
});

test("part-erase split is undoable and restores the original stroke", () => {
  reset();
  const original = stroke("ink", 0, 200);
  scene.strokes = [original];
  const parts = splitStrokeAt(original, 100, 10);
  assert.ok(parts && parts.length === 2);
  assert.notEqual(parts[0]?.id, "ink");
  scene.strokes.splice(0, 1, ...parts);
  pushOp({
    type: "mutate",
    before: [{ bucket: "strokes", value: structuredClone(original) }],
    after: parts.map((value) => ({ bucket: "strokes" as const, value })),
  });
  assert.equal(undo(), true);
  assert.equal(scene.strokes.length, 1);
  assert.equal(scene.strokes[0]?.id, "ink");
  assert.equal(scene.strokes[0]?.points.length, 3);
});

test("same-id style mutate still undoes in place", () => {
  reset();
  scene.shapes = [rect("a", 0)];
  setSelection(["a"]);
  applyStyleToSelection({ opacity: 0.25 });
  assert.equal(scene.shapes[0]?.opacity, 0.25);
  assert.equal(undo(), true);
  assert.equal(scene.shapes[0]?.id, "a");
  assert.equal(scene.shapes[0]?.opacity, undefined);
});

test("step playback hides later steps and fades them in", () => {
  reset();
  scene.shapes = [rect("now", 0, 0, { step: 0 }), rect("later", 120, 0, { step: 1 })];
  assert.equal(maxStep(), 1);
  setStepProgress(0);
  assert.equal(stepVisible(scene.shapes[0]!), true);
  assert.equal(stepVisible(scene.shapes[1]!), false);
  assert.equal(stepAlpha(scene.shapes[1]!, 0), 0);
  setStepProgress(1);
  assert.ok(stepAlpha(scene.shapes[1]!, 1) > 0.9);
});

test("SVG export includes fills, highlighter blend, and a transparent background", () => {
  reset();
  scene.shapes = [rect("a", 10, 20, { fill: "solid", fillColor: "#1d4ed8", opacity: 0.5 })];
  scene.strokes = [{ ...stroke("hi", 0, 40), highlighter: true }];
  scene.connectors = [
    { id: "c1", start: { x: 0, y: 0 }, end: { x: 40, y: 0 }, color: "#c0392b", size: 3 } satisfies Connector,
  ];
  const svg = sceneToSvg({ ...DEFAULT_EXPORT, background: "transparent" });
  assert.match(svg, /<svg /);
  assert.match(svg, /fill="#1d4ed8"/);
  assert.match(svg, /opacity="0.5"/);
  assert.match(svg, /mix-blend-mode:multiply/);
  assert.doesNotMatch(svg, /fill="rgba\(0,0,0,0\)"/);
  assert.match(svg, /stroke="#c0392b"/);
});

test("edge handles n/e/s/w resize only that axis", () => {
  const start = { x: 0, y: 0, w: 100, h: 80 };
  assert.deepEqual(handleAnchor(start, "e"), { x: 100, y: 40 });
  assert.deepEqual(handleAnchor(start, "n"), { x: 50, y: 0 });
  const east = boxFromHandle(start, "e", 140, 40, false);
  assert.equal(east.w, 140);
  assert.equal(east.h, 80);
  const north = boxFromHandle(start, "n", 50, -20, false);
  assert.equal(north.y, -20);
  assert.equal(north.h, 100);
  assert.equal(north.w, 100);
});

test("handleAt reports midpoint and connector endpoint handles", () => {
  reset();
  scene.shapes = [rect("a", 0, 0)];
  setSelection(["a"]);
  assert.equal(handleAt(80, 30, 1), "e");
  assert.equal(handleAt(40, 0, 1), "n");
  scene.shapes = [];
  scene.connectors = [
    { id: "c1", start: { x: 0, y: 0 }, end: { x: 80, y: 0 }, color: "#f0ece4", size: 4 },
  ];
  setSelection(["c1"]);
  assert.equal(handleAt(0, 0, 1), "from");
  assert.equal(handleAt(80, 0, 1), "to");
});

test("applyEndpoint binds a free connector onto a nearby shape", () => {
  reset();
  scene.shapes = [rect("box", 200, 0)];
  scene.connectors = [
    { id: "c1", start: { x: 0, y: 30 }, end: { x: 80, y: 30 }, color: "#f0ece4", size: 4 },
  ];
  setSelection(["c1"]);
  applyEndpoint("to", 220, 20);
  assert.equal(scene.connectors[0]?.toId, "box");
  applyEndpoint("to", 10, 400);
  assert.equal(scene.connectors[0]?.toId, undefined);
  assert.deepEqual(scene.connectors[0]?.end, { x: 10, y: 400 });
});

test("easeCameraTo(ms=0) frames a box immediately", () => {
  reset();
  const target = cameraForBox([0, 0, 400, 200], 800, 600, 72);
  easeCameraTo(target, 0);
  assert.ok(Math.abs(scene.camera.scale - target.scale) < 1e-6);
  assert.ok(Math.abs(scene.camera.x - target.x) < 1e-6);
});
