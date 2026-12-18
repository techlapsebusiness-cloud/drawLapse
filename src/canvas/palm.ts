/**
 * Pen-exclusive palm rejection.
 * Contact width, height and radius are not inputs: iPadOS often defaults them,
 * so pointer type and how many touches are down are the whole test.
 */

/** After the pen lifts, a single touch is still a palm for this long. */
export const PALM_GRACE_MS = 700;

export type PalmView = {
  /** Sticky for this page load. Never written to localStorage. */
  penSeen: boolean;
  penDown: boolean;
  /** Pencil hover (`buttons === 0`). Devices without hover leave this false. */
  penHovering: boolean;
  /** `performance.now()` at the last pen-up. `-Infinity` until the pen has lifted. */
  lastPenUp: number;
  /** Contacts already down, including the one being classified. */
  touchCount: number;
  /** Canvas setting. Bypasses rejection for the whole session once on. */
  fingerDraws: boolean;
};

/** Pen and mouse always draw. Touch draws until a pen has been seen, or when finger draws is on. */
export function canDraw(pointerType: string, view: Pick<PalmView, "penSeen" | "fingerDraws">): boolean {
  if (pointerType === "pen" || pointerType === "mouse") return true;
  if (view.fingerDraws) return true;
  if (!view.penSeen) return true;
  return false;
}

/**
 * A single touch while the pen is down, hovering, or inside the grace window.
 * Two or more touches are a pinch, never a palm.
 */
export function isPalm(pointerType: string, view: PalmView, now: number): boolean {
  if (view.fingerDraws) return false;
  if (pointerType !== "touch") return false;
  if (view.touchCount >= 2) return false;
  return view.penDown || view.penHovering || now - view.lastPenUp < PALM_GRACE_MS;
}

export type SingleTouch = "drop" | "pan" | "tool";

/** One finger, after it has been counted. Dropped contacts do not stroke and do not pan. */
export function singleTouch(view: PalmView, now: number): SingleTouch {
  if (isPalm("touch", view, now)) return "drop";
  if (!canDraw("touch", view)) return "pan";
  return "tool";
}

/**
 * Pen-down and the start of a hover take back one finger gesture.
 * A pinch is not a candidate: callers leave it running.
 * The caller must not commit the gesture it discards.
 */
export function discardsTouchGesture(fromTouch: boolean, fingerDraws: boolean): boolean {
  return fromTouch && !fingerDraws;
}
