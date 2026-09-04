import { clampZoom, panBy, toWorld, zoomAt } from "./camera";
import { pushOp, redo, undo } from "./history";
import { hitTestStrokes } from "./hit";
import {
  computeBbox,
  markPaperDirty,
  markWetDirty,
  newStrokeId,
  scene,
} from "./scene";
import { readTilt } from "./tilt";
import type { Point, Stroke } from "./types";
import { useUI } from "../ui/store";

const PALM_GRACE_MS = 700;
const MIN_SAMPLE_PX = 0.7;
const PEN_ERASER_BUTTON = 32;
const PEN_BARREL_BUTTON = 2;

type Tracked = { x: number; y: number; type: string };

type Pinch = {
  startDist: number;
  startScale: number;
  startWorldX: number;
  startWorldY: number;
};

type Gesture =
  | { kind: "idle" }
  | { kind: "draw"; pointerId: number; lastSx: number; lastSy: number }
  | {
      kind: "erase";
      pointerId: number;
      lastSx: number;
      lastSy: number;
      removed: { index: number; stroke: Stroke }[];
    }
  | { kind: "pan"; pointerId: number; lastX: number; lastY: number }
  | { kind: "pinch"; pinch: Pinch };

function localPoint(
  el: HTMLElement,
  e: { clientX: number; clientY: number },
): { x: number; y: number } {
  const rect = el.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function firstTwo(pointers: Map<number, Tracked>): [Tracked, Tracked] | null {
  if (pointers.size < 2) return null;
  const iter = pointers.values();
  const a = iter.next().value;
  const b = iter.next().value;
  if (!a || !b) return null;
  return [a, b];
}

function coalescedSamples(event: PointerEvent): PointerEvent[] {
  if (typeof event.getCoalescedEvents === "function") {
    const samples = event.getCoalescedEvents();
    if (samples.length > 0) return samples;
  }
  return [event];
}

function readPressure(event: PointerEvent): number {
  if (event.pointerType !== "pen") return 0.5;
  if (event.pressure === 0 && event.buttons !== 0) return 0.5;
  return event.pressure;
}

function hardwareErase(event: PointerEvent): boolean {
  if (event.pointerType !== "pen") return false;
  return (
    (event.buttons & PEN_ERASER_BUTTON) !== 0 ||
    (event.buttons & PEN_BARREL_BUTTON) !== 0
  );
}

function eraserRadius(): number {
  return Math.max(8, 14 / scene.camera.scale);
}

/**
 * All pointer handling. Mutates the scene store and sets dirty flags — never paints.
 */
export function bindInput(el: HTMLElement): () => void {
  const pointers = new Map<number, Tracked>();
  let gesture: Gesture = { kind: "idle" };
  let penDown = false;
  let palmBlockUntil = 0;
  let spaceHeld = false;

  const isPalmRejected = (event: PointerEvent): boolean => {
    if (event.pointerType !== "touch") return false;
    return penDown || performance.now() < palmBlockUntil;
  };

  const beginPinch = (): void => {
    const pts = firstTwo(pointers);
    if (!pts) return;
    const [a, b] = pts;
    const cx = (a.x + b.x) / 2;
    const cy = (a.y + b.y) / 2;
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    if (dist < 1) return;
    const world = toWorld(cx, cy);
    gesture = {
      kind: "pinch",
      pinch: {
        startDist: dist,
        startScale: scene.camera.scale,
        startWorldX: world.x,
        startWorldY: world.y,
      },
    };
    el.style.cursor = "grabbing";
  };

  const appendDrawSample = (sx: number, sy: number, pressure: number): void => {
    if (gesture.kind !== "draw") return;
    if (
      Math.hypot(sx - gesture.lastSx, sy - gesture.lastSy) < MIN_SAMPLE_PX &&
      scene.wetStroke &&
      scene.wetStroke.points.length > 0
    ) {
      return;
    }
    const world = toWorld(sx, sy);
    const point: Point = { x: world.x, y: world.y, p: pressure };
    if (!scene.wetStroke) return;
    scene.wetStroke.points.push(point);
    gesture.lastSx = sx;
    gesture.lastSy = sy;
    markWetDirty();
  };

  const startDraw = (event: PointerEvent, screen: { x: number; y: number }): void => {
    const ui = useUI.getState();
    readTilt(event);
    scene.wetStroke = {
      id: newStrokeId(),
      color: ui.color,
      size: ui.nibSize,
      points: [],
      bbox: [0, 0, 0, 0],
    };
    gesture = { kind: "draw", pointerId: event.pointerId, lastSx: screen.x, lastSy: screen.y };
    const world = toWorld(screen.x, screen.y);
    scene.wetStroke.points.push({ x: world.x, y: world.y, p: readPressure(event) });
    markWetDirty();
  };

  const commitDraw = (): void => {
    const wet = scene.wetStroke;
    scene.wetStroke = null;
    markWetDirty();
    if (!wet || wet.points.length === 0) {
      gesture = { kind: "idle" };
      return;
    }
    wet.bbox = computeBbox(wet.points, wet.size);
    scene.strokes.push(wet);
    pushOp({ type: "add", stroke: wet });
    markPaperDirty();
    gesture = { kind: "idle" };
  };

  const discardDraw = (): void => {
    scene.wetStroke = null;
    markWetDirty();
    gesture = { kind: "idle" };
  };

  const eraseAt = (sx: number, sy: number, removed: { index: number; stroke: Stroke }[]): void => {
    const world = toWorld(sx, sy);
    const extra = eraserRadius();
    const index = hitTestStrokes(scene.strokes, world.x, world.y, extra);
    if (index < 0) return;
    const stroke = scene.strokes[index];
    if (!stroke) return;
    scene.strokes.splice(index, 1);
    removed.push({ index, stroke });
    markPaperDirty();
  };

  const finishErase = (): void => {
    if (gesture.kind === "erase" && gesture.removed.length > 0) {
      pushOp({ type: "erase", entries: gesture.removed });
    }
    gesture = { kind: "idle" };
  };

  const onPointerDown = (event: PointerEvent): void => {
    event.preventDefault();
    if (isPalmRejected(event)) return;

    if (event.pointerType === "pen") penDown = true;

    const screen = localPoint(el, event);
    pointers.set(event.pointerId, {
      x: screen.x,
      y: screen.y,
      type: event.pointerType,
    });
    el.setPointerCapture(event.pointerId);

    const touchCount = [...pointers.values()].filter((p) => p.type === "touch").length;
    if (touchCount >= 2) {
      if (gesture.kind === "draw") discardDraw();
      beginPinch();
      return;
    }

    const ui = useUI.getState();
    const wantsPan =
      spaceHeld ||
      event.button === 1 ||
      ui.tool === "hand" ||
      event.pointerType === "touch";

    if (wantsPan) {
      if (gesture.kind === "draw") discardDraw();
      gesture = { kind: "pan", pointerId: event.pointerId, lastX: screen.x, lastY: screen.y };
      el.style.cursor = "grabbing";
      return;
    }

    if (event.button !== 0 && event.pointerType === "mouse") return;

    if (ui.tool === "eraser" || hardwareErase(event)) {
      const removed: { index: number; stroke: Stroke }[] = [];
      eraseAt(screen.x, screen.y, removed);
      gesture = {
        kind: "erase",
        pointerId: event.pointerId,
        lastSx: screen.x,
        lastSy: screen.y,
        removed,
      };
      el.style.cursor = "cell";
      return;
    }

    startDraw(event, screen);
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (isPalmRejected(event)) return;

    const screen = localPoint(el, event);
    if (pointers.has(event.pointerId)) {
      pointers.set(event.pointerId, {
        x: screen.x,
        y: screen.y,
        type: event.pointerType,
      });
    }

    if (gesture.kind === "pinch") {
      const pts = firstTwo(pointers);
      if (!pts) return;
      const [a, b] = pts;
      const cx = (a.x + b.x) / 2;
      const cy = (a.y + b.y) / 2;
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const { pinch } = gesture;
      scene.camera.scale = clampZoom(pinch.startScale * (dist / pinch.startDist));
      scene.camera.x = cx - pinch.startWorldX * scene.camera.scale;
      scene.camera.y = cy - pinch.startWorldY * scene.camera.scale;
      markPaperDirty();
      if (scene.wetStroke) markWetDirty();
      return;
    }

    if (gesture.kind === "pan" && gesture.pointerId === event.pointerId) {
      panBy(screen.x - gesture.lastX, screen.y - gesture.lastY);
      gesture.lastX = screen.x;
      gesture.lastY = screen.y;
      markPaperDirty();
      if (scene.wetStroke) markWetDirty();
      return;
    }

    if (gesture.kind === "draw" && gesture.pointerId === event.pointerId) {
      readTilt(event);
      for (const sample of coalescedSamples(event)) {
        const p = localPoint(el, sample);
        appendDrawSample(p.x, p.y, readPressure(sample));
      }
      return;
    }

    if (gesture.kind === "erase" && gesture.pointerId === event.pointerId) {
      for (const sample of coalescedSamples(event)) {
        const p = localPoint(el, sample);
        if (Math.hypot(p.x - gesture.lastSx, p.y - gesture.lastSy) < MIN_SAMPLE_PX) {
          continue;
        }
        gesture.lastSx = p.x;
        gesture.lastSy = p.y;
        eraseAt(p.x, p.y, gesture.removed);
      }
    }
  };

  const endPointer = (event: PointerEvent): void => {
    if (event.pointerType === "pen") {
      penDown = false;
      palmBlockUntil = performance.now() + PALM_GRACE_MS;
    }

    pointers.delete(event.pointerId);
    if (el.hasPointerCapture(event.pointerId)) {
      el.releasePointerCapture(event.pointerId);
    }

    if (gesture.kind === "draw" && gesture.pointerId === event.pointerId) {
      for (const sample of coalescedSamples(event)) {
        const p = localPoint(el, sample);
        appendDrawSample(p.x, p.y, readPressure(sample));
      }
      commitDraw();
    } else if (gesture.kind === "erase" && gesture.pointerId === event.pointerId) {
      finishErase();
    } else if (gesture.kind === "pan" && gesture.pointerId === event.pointerId) {
      gesture = { kind: "idle" };
    } else if (gesture.kind === "pinch") {
      if (pointers.size < 2) {
        const remaining = pointers.values().next().value;
        if (remaining) {
          const remainingId = pointers.keys().next().value ?? event.pointerId;
          gesture = {
            kind: "pan",
            pointerId: remainingId,
            lastX: remaining.x,
            lastY: remaining.y,
          };
        } else {
          gesture = { kind: "idle" };
        }
      }
    }

    if (gesture.kind === "idle") syncCursor(el);
  };

  const onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    const point = localPoint(el, event);
    if (event.ctrlKey || event.metaKey) {
      const factor = Math.exp(-event.deltaY * 0.012);
      zoomAt(point.x, point.y, scene.camera.scale * factor);
    } else {
      panBy(-event.deltaX, -event.deltaY);
    }
    markPaperDirty();
    if (scene.wetStroke) markWetDirty();
  };

  const onContextMenu = (event: Event): void => {
    event.preventDefault();
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.code === "Space") {
      spaceHeld = true;
      if (gesture.kind === "idle") el.style.cursor = "grab";
      event.preventDefault();
    }

    const meta = event.metaKey || event.ctrlKey;
    if (meta && event.code === "KeyZ") {
      event.preventDefault();
      const changed = event.shiftKey ? redo() : undo();
      if (changed) {
        markPaperDirty();
        markWetDirty();
      }
      return;
    }

    if (event.repeat || meta || event.altKey) return;
    if (event.code === "Digit1") useUI.getState().setTool("pen");
    if (event.code === "Digit2") useUI.getState().setTool("eraser");
    if (event.code === "Digit3") useUI.getState().setTool("hand");
  };

  const onKeyUp = (event: KeyboardEvent): void => {
    if (event.code === "Space") {
      spaceHeld = false;
      if (gesture.kind === "idle") syncCursor(el);
    }
  };

  el.addEventListener("pointerdown", onPointerDown);
  el.addEventListener("pointermove", onPointerMove);
  el.addEventListener("pointerup", endPointer);
  el.addEventListener("pointercancel", endPointer);
  el.addEventListener("wheel", onWheel, { passive: false });
  el.addEventListener("contextmenu", onContextMenu);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  return () => {
    el.removeEventListener("pointerdown", onPointerDown);
    el.removeEventListener("pointermove", onPointerMove);
    el.removeEventListener("pointerup", endPointer);
    el.removeEventListener("pointercancel", endPointer);
    el.removeEventListener("wheel", onWheel);
    el.removeEventListener("contextmenu", onContextMenu);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    el.style.cursor = "";
  };
}

function syncCursor(el: HTMLElement): void {
  el.style.cursor = "";
}
