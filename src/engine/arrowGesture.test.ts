import assert from "node:assert/strict";
import test from "node:test";

type Listener = (event: unknown) => void;

const g = globalThis as Record<string, unknown>;
g.window ??= {
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  setTimeout,
  clearTimeout,
  addEventListener() {},
  removeEventListener() {},
  devicePixelRatio: 1,
};
for (const name of ["Element", "HTMLElement", "HTMLTextAreaElement", "HTMLInputElement"]) {
  g[name] ??= class {};
}

const { bindInput, fromOverlay } = await import("./input.ts");
const { connectorPath } = await import("./connectors.ts");
const { resetHistory, undo } = await import("./history.ts");
const { scene } = await import("./scene.ts");
const { translateShape } = await import("./shapes.ts");
const { useUI } = await import("../ui/store.ts");
import type { RectShape } from "./types.ts";

function rect(id: string, x: number, y: number, w = 120, h = 80): RectShape {
  return { id, kind: "rect", x, y, w, h, color: "#f0ece4", size: 4, bbox: [x, y, x + w, y + h] };
}

function fakeViewport() {
  const listeners = new Map<string, Listener[]>();
  let captures = 0;
  const el = {
    style: {} as Record<string, string>,
    addEventListener(type: string, fn: Listener) {
      listeners.set(type, [...(listeners.get(type) ?? []), fn]);
    },
    removeEventListener(type: string, fn: Listener) {
      listeners.set(type, (listeners.get(type) ?? []).filter((item) => item !== fn));
    },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 800, right: 1000, bottom: 800 }),
    setPointerCapture() {
      captures += 1;
    },
    releasePointerCapture() {},
    hasPointerCapture: () => false,
    clientWidth: 1000,
    clientHeight: 800,
  };
  const fire = (type: string, x: number, y: number, target: unknown = null): void => {
    const event = {
      type,
      target,
      pointerId: 1,
      pointerType: "mouse",
      button: 0,
      buttons: type === "pointerup" ? 0 : 1,
      clientX: x,
      clientY: y,
      pressure: 0.5,
      detail: 1,
      shiftKey: false,
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      deltaX: 0,
      deltaY: 40,
      timeStamp: performance.now(),
      preventDefault() {},
      stopPropagation() {},
    };
    for (const fn of listeners.get(type) ?? []) fn(event);
  };
  return { el, fire, captures: () => captures };
}

function freshScene(): void {
  resetHistory();
  scene.camera = { x: 0, y: 0, scale: 1 };
  scene.shapes = [rect("a", 0, 0), rect("b", 400, 0)];
  scene.connectors = [];
  scene.strokes = [];
  scene.selectedIds = [];
  scene.draftShape = null;
  scene.draftBind = null;
  scene.wetStroke = null;
}

test("an event from a port or the quick-add popup is left to the overlay", () => {
  const inside = { closest: (selector: string) => (selector === "[data-ic-overlay]" ? {} : null) };
  const outside = { closest: () => null };
  assert.equal(fromOverlay({ target: inside as unknown as EventTarget }), true);
  assert.equal(fromOverlay({ target: outside as unknown as EventTarget }), false);
  assert.equal(fromOverlay({ target: null }), false);

  freshScene();
  useUI.setState({ tool: "select" });
  const view = fakeViewport();
  const unbind = bindInput(view.el as unknown as HTMLElement, { windowKeys: false });
  const camera = { ...scene.camera };
  view.fire("pointerdown", 60, 40, inside);
  view.fire("pointermove", 90, 60, inside);
  view.fire("wheel", 60, 40, inside);
  view.fire("pointerup", 90, 60, inside);
  assert.equal(view.captures(), 0);
  assert.deepEqual(scene.camera, camera);
  assert.equal(scene.shapes[0]?.kind === "rect" ? scene.shapes[0].x : -1, 0);
  unbind();
});

test("dragging the arrow from one card to another makes one connector that follows both", () => {
  freshScene();
  useUI.setState({ tool: "arrow", toolLocked: false });
  const view = fakeViewport();
  const unbind = bindInput(view.el as unknown as HTMLElement, { windowKeys: false });
  view.fire("pointerdown", 60, 40);
  view.fire("pointermove", 200, 40);
  assert.ok(scene.draftShape, "the preview follows the pointer");
  view.fire("pointermove", 440, 40);
  view.fire("pointerup", 440, 40);
  assert.equal(scene.connectors.length, 1);
  assert.equal(scene.strokes.length, 0);
  assert.equal(scene.draftShape, null);
  const link = scene.connectors[0];
  assert.ok(link);
  assert.equal(link.fromId, "a");
  assert.equal(link.toId, "b");
  assert.equal(link.fromSide, null);
  assert.equal(link.toSide, null);
  assert.equal(useUI.getState().tool, "arrow");

  const before = connectorPath(link)?.at(-1);
  const b = scene.shapes[1];
  assert.ok(b && before);
  translateShape(b, -276, 0);
  const after = connectorPath(link);
  assert.ok(after && after.length >= 2, "two cards 4px apart still draw a wire");
  assert.notDeepEqual(after.at(-1), before);

  assert.equal(undo(), true);
  assert.equal(scene.connectors.length, 0);
  unbind();
});

test("a short arrow press arms the two-click arrow instead of dropping it", () => {
  freshScene();
  useUI.setState({ tool: "arrow", toolLocked: false });
  const view = fakeViewport();
  const unbind = bindInput(view.el as unknown as HTMLElement, { windowKeys: false });
  view.fire("pointerdown", 60, 40);
  view.fire("pointerup", 61, 40);
  assert.equal(scene.connectors.length, 0);
  assert.ok(scene.draftBind?.from, "the start stays armed");
  view.fire("pointerdown", 440, 40);
  view.fire("pointerup", 440, 40);
  assert.equal(scene.connectors.length, 1);
  unbind();
});

test("starting a pencil stroke clears an unfinished arrow preview", () => {
  freshScene();
  useUI.setState({ tool: "arrow", toolLocked: false });
  const view = fakeViewport();
  const unbind = bindInput(view.el as unknown as HTMLElement, { windowKeys: false });
  view.fire("pointerdown", 600, 300);
  view.fire("pointerup", 600, 300);
  view.fire("pointermove", 700, 400);
  assert.ok(scene.draftShape);
  useUI.setState({ tool: "pen" });
  view.fire("pointerdown", 650, 500);
  assert.equal(scene.draftShape, null);
  assert.equal(scene.draftBind, null);
  assert.ok(scene.wetStroke);
  view.fire("pointerup", 680, 520);
  unbind();
});
