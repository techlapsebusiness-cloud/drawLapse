import { markWetDirty } from "./scene";

export type GuideLine = { x1: number; y1: number; x2: number; y2: number };

export type SnapBox = { x: number; y: number; w: number; h: number };

let lines: GuideLine[] = [];

export function activeGuides(): readonly GuideLine[] {
  return lines;
}

export function clearGuides(): void {
  if (lines.length === 0) return;
  lines = [];
  markWetDirty();
}

export function setGuides(next: GuideLine[]): void {
  lines = next;
  markWetDirty();
}

function xs(box: SnapBox): number[] {
  return [box.x, box.x + box.w / 2, box.x + box.w];
}

function ys(box: SnapBox): number[] {
  return [box.y, box.y + box.h / 2, box.y + box.h];
}

/** Snap a moving box to peer edges and centres. Returns the correction and the rules to draw. */
export function snapBoxToPeers(
  box: SnapBox,
  peers: readonly SnapBox[],
  scale: number,
): { dx: number; dy: number; guides: GuideLine[] } {
  const thresh = 6 / Math.max(scale, 0.2);
  let bestX: { d: number; guide: GuideLine } | null = null;
  let bestY: { d: number; guide: GuideLine } | null = null;
  for (const peer of peers) {
    for (const from of xs(box)) {
      for (const to of xs(peer)) {
        const d = to - from;
        if (Math.abs(d) > thresh) continue;
        if (bestX && Math.abs(d) >= Math.abs(bestX.d)) continue;
        const y1 = Math.min(box.y, peer.y);
        const y2 = Math.max(box.y + box.h, peer.y + peer.h);
        bestX = { d, guide: { x1: to, y1, x2: to, y2 } };
      }
    }
    for (const from of ys(box)) {
      for (const to of ys(peer)) {
        const d = to - from;
        if (Math.abs(d) > thresh) continue;
        if (bestY && Math.abs(d) >= Math.abs(bestY.d)) continue;
        const x1 = Math.min(box.x, peer.x);
        const x2 = Math.max(box.x + box.w, peer.x + peer.w);
        bestY = { d, guide: { x1, y1: to, x2, y2: to } };
      }
    }
  }
  const guides: GuideLine[] = [];
  if (bestX) guides.push(bestX.guide);
  if (bestY) guides.push(bestY.guide);
  return { dx: bestX?.d ?? 0, dy: bestY?.d ?? 0, guides };
}
