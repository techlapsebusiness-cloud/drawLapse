import assert from "node:assert/strict";
import test from "node:test";
import { connectorEnds, connectorPath } from "./connectors.ts";
import { placeConnectedStamp } from "./connect.ts";
import { resetHistory, undo } from "./history.ts";
import {
  PORT_CORNER,
  PORT_STUB,
  PORT_ZOOM_MIN,
  facingSide,
  orthogonalRoute,
  portHitPx,
  portVisualPx,
  portsSuppressed,
  resolvePort,
  strokeBridge,
} from "./ports.ts";
import { scene } from "./scene.ts";
import { translateShape } from "./shapes.ts";
import type { Connector, RectShape } from "./types.ts";

function rect(id: string, x: number, y: number, w = 120, h = 80): RectShape {
  return { id, kind: "rect", x, y, w, h, color: "#f0ece4", size: 4, bbox: [x, y, x + w, y + h] };
}

test("port dots and hit targets stay different sizes", () => {
  assert.equal(portVisualPx(false), 9);
  assert.equal(portVisualPx(true), 11);
  assert.equal(portHitPx(false), 34);
  assert.equal(portHitPx(true), 44);
  assert.ok(portHitPx(true) > portVisualPx(true));
});

test("ports hide below 60% zoom and stay at 60%", () => {
  assert.equal(portsSuppressed(0.4), true);
  assert.equal(portsSuppressed(PORT_ZOOM_MIN), false);
  assert.equal(portsSuppressed(1), false);
});

test("a pinned side stays put and an automatic side faces the other shape", () => {
  const box = rect("a", 0, 0);
  assert.equal(facingSide(box, { x: 400, y: 40 }), "e");
  assert.equal(facingSide(box, { x: -200, y: 40 }), "w");
  assert.equal(facingSide(box, { x: 40, y: -200 }), "n");
  const pinned = resolvePort(box, "e", { x: 40, y: -400 });
  assert.equal(pinned.side, "e");
  assert.equal(pinned.point.x, 120);
  const auto = resolvePort(box, null, { x: 40, y: -400 });
  assert.equal(auto.side, "n");
});

test("orthogonal route leaves perpendicular by the stub and rounds the corner", () => {
  const start = { x: 100, y: 40 };
  const end = { x: 300, y: 40 };
  const pts = orthogonalRoute(start, { x: 1, y: 0 }, end, { x: -1, y: 0 });
  assert.ok(pts.some((p) => Math.abs(p.x - (start.x + PORT_STUB)) < 1 && Math.abs(p.y - start.y) < 1));
  assert.ok(pts.some((p) => Math.abs(p.x - (end.x - PORT_STUB)) < 1 && Math.abs(p.y - end.y) < 1));
  assert.ok(pts.length > 6, "corners are filleted");
  assert.equal(PORT_CORNER, 9);
});

test("an automatic side flips when a box moves past its partner, and a pin does not", () => {
  const a = rect("a", 0, 0);
  const b = rect("b", 400, 0);
  const loose: Connector = {
    id: "loose",
    fromId: "a",
    toId: "b",
    fromSide: null,
    toSide: null,
    color: "#f0ece4",
    size: 4,
  };
  const pinned: Connector = {
    id: "pin",
    fromId: "a",
    toId: "b",
    fromSide: "e",
    toSide: null,
    color: "#f0ece4",
    size: 4,
  };
  scene.shapes = [a, b];
  scene.connectors = [loose, pinned];
  scene.strokes = [];
  const before = connectorEnds(loose);
  const pinBefore = connectorEnds(pinned);
  assert.ok(before && pinBefore);
  assert.equal(pinBefore.start.x, 120);
  translateShape(b, -500, -300);
  const after = connectorEnds(loose);
  const pinAfter = connectorEnds(pinned);
  assert.ok(after && pinAfter);
  assert.notEqual(before.start.y, after.start.y);
  assert.equal(pinAfter.start.x, 120);
  assert.equal(pinAfter.start.y, 40);
  const path = connectorPath(pinned);
  assert.ok(path && path.length > 2);
});

test("quick add creates the component and the connector, and one undo removes both", () => {
  resetHistory();
  scene.shapes = [rect("a", 0, 0)];
  scene.connectors = [];
  scene.strokes = [];
  scene.selectedIds = [];
  assert.equal(placeConnectedStamp("client", 400, 80, "a", "e"), true);
  assert.equal(scene.shapes.length, 2);
  assert.equal(scene.connectors.length, 1);
  const link = scene.connectors[0];
  const stamp = scene.shapes[1];
  assert.ok(link && stamp);
  assert.equal(link.fromId, "a");
  assert.equal(link.toId, stamp.id);
  assert.equal(link.fromSide, "e");
  assert.equal(link.toSide, null);
  assert.equal(stamp.kind, "stamp");
  assert.equal(undo(), true);
  assert.equal(scene.shapes.length, 1);
  assert.equal(scene.connectors.length, 0);
});

test("a pencil stroke becomes a connector only when both ends sit inside shapes and the stroke leaves the source", () => {
  const a = rect("a", 0, 0);
  const b = rect("b", 300, 0);
  const bridge = strokeBridge(
    [
      { x: 40, y: 40 },
      { x: 160, y: 40 },
      { x: 340, y: 40 },
    ],
    [a, b],
  );
  assert.equal(bridge?.from.id, "a");
  assert.equal(bridge?.to.id, "b");
  assert.equal(
    strokeBridge(
      [
        { x: 40, y: 40 },
        { x: 200, y: 40 },
      ],
      [a, b],
    ),
    null,
  );
  assert.equal(
    strokeBridge(
      [
        { x: 20, y: 20 },
        { x: 40, y: 30 },
        { x: 50, y: 50 },
      ],
      [a, b],
    ),
    null,
  );
});
