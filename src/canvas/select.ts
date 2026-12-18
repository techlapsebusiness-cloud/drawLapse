import type { WorldPt } from "./coords";
import { NODE_H, NODE_W, type Item } from "./scene";

/** Screen px a press must travel before it is a marquee rather than a click. */
export const PRESS_PX = 4;

export type Rect = { minX: number; minY: number; maxX: number; maxY: number };

export function movedPast(dx: number, dy: number): boolean {
  return dx * dx + dy * dy >= PRESS_PX * PRESS_PX;
}

export function rectBetween(a: WorldPt, b: WorldPt): Rect {
  return { minX: Math.min(a.x, b.x), minY: Math.min(a.y, b.y), maxX: Math.max(a.x, b.x), maxY: Math.max(a.y, b.y) };
}

/** Click replaces. Shift-click adds or removes. A click on nothing clears, unless shift is held. */
export function selectionAfterClick(current: readonly string[], id: string | null, shift: boolean): string[] {
  if (id === null) return shift ? [...current] : [];
  if (!shift) return [id];
  return current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
}

/** Nodes whose rectangle meets the marquee, in scene order. */
export function nodesTouching(items: readonly Item[], box: Rect): string[] {
  const ids: string[] = [];
  for (const item of items) {
    if (item.type !== "node") continue;
    const x1 = item.x + NODE_W;
    const y1 = item.y + NODE_H;
    if (item.x <= box.maxX && x1 >= box.minX && item.y <= box.maxY && y1 >= box.minY) ids.push(item.id);
  }
  return ids;
}

/** World units. The dragged node's top-left snaps here when no edge is in range. */
export const GRID = 8;
/** World units. An edge within this distance wins over the grid. */
export const ALIGN = 6;

export type Guide = { axis: "x" | "y"; at: number };

type Placed = { x: number; y: number };

const xs = (x: number): number[] => [x, x + NODE_W / 2, x + NODE_W];
const ys = (y: number): number[] => [y, y + NODE_H / 2, y + NODE_H];

/** Smallest edge-to-edge adjustment within `ALIGN`, or null when nothing is close. */
function bestAlign(moving: readonly number[][], still: readonly number[][]): number | null {
  let best: number | null = null;
  for (const edges of moving) {
    for (const edge of edges) {
      for (const other of still) {
        for (const target of other) {
          const delta = target - edge;
          if (Math.abs(delta) <= ALIGN && (best === null || Math.abs(delta) < Math.abs(best))) best = delta;
        }
      }
    }
  }
  return best;
}

/**
 * One adjustment for the whole selection. `proposed` positions are where the pointer
 * would put the nodes; the dragged node is first, and its top-left supplies the grid.
 * Alignment with a stationary edge, within 6, replaces the grid on that axis.
 */
export function snapMove(proposed: readonly Placed[], still: readonly Placed[]): { dx: number; dy: number; guides: Guide[] } {
  if (proposed.length === 0) return { dx: 0, dy: 0, guides: [] };
  const lead = proposed[0]!;
  const dx = bestAlign(proposed.map((p) => xs(p.x)), still.map((p) => xs(p.x))) ?? Math.round(lead.x / GRID) * GRID - lead.x;
  const dy = bestAlign(proposed.map((p) => ys(p.y)), still.map((p) => ys(p.y))) ?? Math.round(lead.y / GRID) * GRID - lead.y;
  const guides: Guide[] = [];
  const seenX = new Set<number>();
  const seenY = new Set<number>();
  for (const node of proposed) {
    for (const edge of xs(node.x + dx)) {
      for (const other of still) {
        for (const target of xs(other.x)) {
          if (Math.abs(edge - target) < 1e-6 && !seenX.has(target)) {
            seenX.add(target);
            guides.push({ axis: "x", at: target });
          }
        }
      }
    }
    for (const edge of ys(node.y + dy)) {
      for (const other of still) {
        for (const target of ys(other.y)) {
          if (Math.abs(edge - target) < 1e-6 && !seenY.has(target)) {
            seenY.add(target);
            guides.push({ axis: "y", at: target });
          }
        }
      }
    }
  }
  return { dx, dy, guides };
}

/** A marquee replaces the selection. Shift adds the nodes it meets. */
export function selectionAfterMarquee(current: readonly string[], hit: readonly string[], shift: boolean): string[] {
  if (!shift) return [...hit];
  const seen = new Set(current);
  const next = [...current];
  for (const id of hit) {
    if (!seen.has(id)) next.push(id);
  }
  return next;
}
