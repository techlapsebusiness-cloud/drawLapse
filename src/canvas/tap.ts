/** A second tap on the same node inside this window opens the editor. */
export const TAP_MS = 320;

export type LastTap = { id: string; t: number } | null;

/** True when this tap is the second one on `id` inside `TAP_MS`. */
export function isDoubleTap(last: LastTap, id: string, now: number): boolean {
  return last !== null && last.id === id && now - last.t < TAP_MS;
}

/**
 * Record a completed tap. `id` is the node that was tapped, or null for anything else
 * (empty canvas, a stroke, a port). A null id clears the count, so tap, empty, tap
 * does not open the editor.
 */
export function recordTap(last: LastTap, id: string | null, now: number): LastTap {
  if (id === null) return null;
  if (isDoubleTap(last, id, now)) return null;
  return { id, t: now };
}
