/** Vertical travel past this, and taller than the horizontal travel, is a panel scroll. */
export const SCROLL_AXIS = 10;
/** Horizontal travel past this, and wider than the vertical travel, starts a drag. */
export const DRAG_AXIS = 10;
/** Coarse pointers may also drag after holding still long enough to mean it. */
export const HOLD_MS = 220;
export const HOLD_DIST = 10;
/** A release inside this distance, with no drag started, arms the stamp. */
export const TAP_MAX = 8;
/** Fine pointers drag as soon as the pointer moves this far in any direction. */
export const FINE_DRAG = 4;

export type StampGesture = {
  pointerId: number;
  x0: number;
  y0: number;
  x: number;
  y: number;
  t0: number;
  phase: "pending" | "dragging";
};

export type StampGestureEffect =
  | { kind: "capture" }
  | { kind: "release" }
  | { kind: "scroll" }
  | { kind: "drag-start"; x: number; y: number }
  | { kind: "drag-move"; x: number; y: number }
  | { kind: "drag-end"; x: number; y: number }
  | { kind: "tap" };

export type StampGestureEvent =
  | { type: "down"; pointerId: number; x: number; y: number; t: number }
  | { type: "move"; pointerId: number; x: number; y: number; t: number; coarse: boolean }
  | { type: "up"; pointerId: number; x: number; y: number };

export function reduceStampGesture(
  state: StampGesture | null,
  event: StampGestureEvent,
): { state: StampGesture | null; effects: StampGestureEffect[] } {
  if (event.type === "down") {
    if (state) return { state, effects: [] };
    return {
      state: {
        pointerId: event.pointerId,
        x0: event.x,
        y0: event.y,
        x: event.x,
        y: event.y,
        t0: event.t,
        phase: "pending",
      },
      effects: [{ kind: "capture" }],
    };
  }

  if (!state || event.pointerId !== state.pointerId) return { state, effects: [] };

  if (event.type === "move") {
    const dx = Math.abs(event.x - state.x0);
    const dy = Math.abs(event.y - state.y0);
    const hypot = Math.hypot(event.x - state.x0, event.y - state.y0);
    const moved = { ...state, x: event.x, y: event.y };
    if (state.phase === "dragging") {
      return { state: moved, effects: [{ kind: "drag-move", x: event.x, y: event.y }] };
    }
    if (event.coarse) {
      if (dy > SCROLL_AXIS && dy > dx) {
        return { state: null, effects: [{ kind: "release" }, { kind: "scroll" }] };
      }
      if (dx > DRAG_AXIS && dx > dy) {
        return {
          state: { ...moved, phase: "dragging" },
          effects: [{ kind: "drag-start", x: event.x, y: event.y }],
        };
      }
      if (hypot > HOLD_DIST && event.t - state.t0 >= HOLD_MS) {
        return {
          state: { ...moved, phase: "dragging" },
          effects: [{ kind: "drag-start", x: event.x, y: event.y }],
        };
      }
      return { state: moved, effects: [] };
    }
    if (hypot >= FINE_DRAG) {
      return {
        state: { ...moved, phase: "dragging" },
        effects: [{ kind: "drag-start", x: event.x, y: event.y }],
      };
    }
    return { state: moved, effects: [] };
  }

  const hypot = Math.hypot(event.x - state.x0, event.y - state.y0);
  if (state.phase === "dragging") {
    return { state: null, effects: [{ kind: "release" }, { kind: "drag-end", x: event.x, y: event.y }] };
  }
  if (hypot < TAP_MAX) {
    return { state: null, effects: [{ kind: "release" }, { kind: "tap" }] };
  }
  return { state: null, effects: [{ kind: "release" }] };
}
