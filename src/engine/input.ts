import { clampZoom, panBy, toWorld, zoomAt } from "./camera";
import { markPaperDirty, scene } from "./scene";

type Pointer = { x: number; y: number };

type Pinch = {
  startDist: number;
  startScale: number;
  startWorldX: number;
  startWorldY: number;
};

function localPoint(
  el: HTMLElement,
  e: { clientX: number; clientY: number },
): Pointer {
  const rect = el.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function firstTwo(pointers: Map<number, Pointer>): [Pointer, Pointer] | null {
  if (pointers.size < 2) return null;
  const iter = pointers.values();
  const a = iter.next().value;
  const b = iter.next().value;
  if (!a || !b) return null;
  return [a, b];
}

/**
 * Camera navigation only. Full stylus capture lands in the next milestone.
 * Mutates the scene store and sets dirty flags — never paints.
 */
export function bindInput(el: HTMLElement): () => void {
  const pointers = new Map<number, Pointer>();
  let lastPan: Pointer | null = null;
  let pinch: Pinch | null = null;

  const beginPinch = (): void => {
    const pts = firstTwo(pointers);
    if (!pts) return;
    const [a, b] = pts;
    const cx = (a.x + b.x) / 2;
    const cy = (a.y + b.y) / 2;
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    if (dist < 1) return;
    const world = toWorld(cx, cy);
    pinch = {
      startDist: dist,
      startScale: scene.camera.scale,
      startWorldX: world.x,
      startWorldY: world.y,
    };
    lastPan = null;
  };

  const onPointerDown = (e: PointerEvent): void => {
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    const point = localPoint(el, e);
    pointers.set(e.pointerId, point);
    if (pointers.size >= 2) {
      beginPinch();
    } else {
      lastPan = point;
      pinch = null;
    }
    el.style.cursor = "grabbing";
  };

  const onPointerMove = (e: PointerEvent): void => {
    if (!pointers.has(e.pointerId)) return;
    const point = localPoint(el, e);
    pointers.set(e.pointerId, point);

    if (pointers.size >= 2) {
      if (!pinch) beginPinch();
      if (!pinch) return;
      const pts = firstTwo(pointers);
      if (!pts) return;
      const [a, b] = pts;
      const cx = (a.x + b.x) / 2;
      const cy = (a.y + b.y) / 2;
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      scene.camera.scale = clampZoom(pinch.startScale * (dist / pinch.startDist));
      scene.camera.x = cx - pinch.startWorldX * scene.camera.scale;
      scene.camera.y = cy - pinch.startWorldY * scene.camera.scale;
      markPaperDirty();
      return;
    }

    if (lastPan) {
      panBy(point.x - lastPan.x, point.y - lastPan.y);
      lastPan = point;
      markPaperDirty();
    }
  };

  const endPointer = (e: PointerEvent): void => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    pinch = null;
    if (pointers.size === 1) {
      const remaining = pointers.values().next().value;
      lastPan = remaining ?? null;
    } else {
      lastPan = null;
      el.style.cursor = "grab";
    }
    if (el.hasPointerCapture(e.pointerId)) {
      el.releasePointerCapture(e.pointerId);
    }
  };

  const onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const point = localPoint(el, e);
    if (e.ctrlKey || e.metaKey) {
      const factor = Math.exp(-e.deltaY * 0.012);
      zoomAt(point.x, point.y, scene.camera.scale * factor);
    } else {
      panBy(-e.deltaX, -e.deltaY);
    }
    markPaperDirty();
  };

  const onContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  el.addEventListener("pointerdown", onPointerDown);
  el.addEventListener("pointermove", onPointerMove);
  el.addEventListener("pointerup", endPointer);
  el.addEventListener("pointercancel", endPointer);
  el.addEventListener("wheel", onWheel, { passive: false });
  el.addEventListener("contextmenu", onContextMenu);

  return () => {
    el.removeEventListener("pointerdown", onPointerDown);
    el.removeEventListener("pointermove", onPointerMove);
    el.removeEventListener("pointerup", endPointer);
    el.removeEventListener("pointercancel", endPointer);
    el.removeEventListener("wheel", onWheel);
    el.removeEventListener("contextmenu", onContextMenu);
    el.style.cursor = "";
  };
}
