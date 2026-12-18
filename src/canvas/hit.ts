import { toWorld, type ScreenPt, type Viewport, type WorldPt } from "./coords";
import { strokeHit } from "./eraser";
import { NODE_H, NODE_W, type Item, type Node, type Stroke } from "./scene";

/** True when `p` lies inside the node's world rectangle, border included. */
export function nodeHit(node: Node, p: WorldPt): boolean {
  return p.x >= node.x && p.y >= node.y && p.x <= node.x + NODE_W && p.y <= node.y + NODE_H;
}

/** The topmost node under a world point. Screen points are converted before this is called. */
export function topmostNode(items: readonly Item[], p: WorldPt): Node | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i]!;
    if (item.type === "node" && nodeHit(item, p)) return item;
  }
  return null;
}

/**
 * Diagram hit testing at the input boundary. One `toWorld` conversion, then a world-space test.
 * The node's stored position is never rewritten for the current pan or zoom.
 */
export function nodeAt(items: readonly Item[], screen: ScreenPt, viewport: Viewport): Node | null {
  return topmostNode(items, toWorld(screen, viewport));
}

/** The topmost node or stroke under a world point. Edges are not selectable yet. */
export function pickSelectable(items: readonly Item[], p: WorldPt, strokeRadius: number): Node | Stroke | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i]!;
    if (item.type === "node" && nodeHit(item, p)) return item;
    if (item.type === "stroke" && strokeHit(item, p, strokeRadius)) return item;
  }
  return null;
}
