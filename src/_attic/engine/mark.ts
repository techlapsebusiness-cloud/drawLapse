/** Shared diagram chrome. Arrowheads, flow pills, and labels stay in proportion. */
export function markFromStroke(size: number): number {
  return Math.max(28, size * 5.5);
}

export function flowRadius(size: number): number {
  return Math.max(2.2, markFromStroke(size) * 0.1);
}

export function labelFromStroke(size: number): number {
  return Math.max(20, Math.min(32, markFromStroke(size) * 0.78));
}

export function archTitleFont(w: number, h: number): number {
  const span = Math.min(w, h);
  return Math.max(20, Math.min(28, span * 0.17));
}

export function strokeWeight(size: number): number {
  return Math.max(2.8, markFromStroke(size) * 0.12);
}
