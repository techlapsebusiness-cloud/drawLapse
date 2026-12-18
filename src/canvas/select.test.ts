import assert from "node:assert/strict";
import test from "node:test";
import { worldPt } from "./coords.ts";
import { movedPast, nodesTouching, PRESS_PX, rectBetween, selectionAfterClick, selectionAfterMarquee, snapMove } from "./select.ts";
import type { Item, Node } from "./scene.ts";

function node(id: string, x: number, y: number): Node {
  return { type: "node", id, x, y, kind: "basic", icon: null, title: id, detail: "" };
}

const items: Item[] = [node("a", 0, 0), node("b", 0, 80), node("c", 400, 0)];

test("click replaces, shift-click toggles, and an empty click clears", () => {
  assert.deepEqual(selectionAfterClick(["a"], "b", false), ["b"]);
  assert.deepEqual(selectionAfterClick(["a"], "b", true), ["a", "b"]);
  assert.deepEqual(selectionAfterClick(["a", "b"], "a", true), ["b"]);
  assert.deepEqual(selectionAfterClick(["a", "b"], null, false), []);
  assert.deepEqual(selectionAfterClick(["a"], null, true), ["a"]);
});

test("a marquee takes the nodes it meets, and shift adds them", () => {
  const box = rectBetween(worldPt(-10, -10), worldPt(100, 100));
  assert.deepEqual(nodesTouching(items, box), ["a", "b"]);
  assert.deepEqual(selectionAfterMarquee(["c"], nodesTouching(items, box), false), ["a", "b"]);
  assert.deepEqual(selectionAfterMarquee(["c"], nodesTouching(items, box), true), ["c", "a", "b"]);
  assert.deepEqual(nodesTouching(items, rectBetween(worldPt(500, 500), worldPt(520, 520))), []);
});

test("a move snaps to the 8px grid, and a nearer edge wins with a guide", () => {
  const grid = snapMove([{ x: 90, y: 10 }], []);
  assert.deepEqual({ dx: grid.dx, dy: grid.dy }, { dx: -2, dy: -2 });
  assert.deepEqual(grid.guides, []);

  const align = snapMove([{ x: 35, y: 80 }], [{ x: 40, y: 200 }]);
  assert.equal(align.dx, 5);
  assert.equal(align.dy, 0);
  assert.deepEqual(
    align.guides.map((guide) => guide.at),
    [40, 136, 232],
  );

  const pair = snapMove(
    [{ x: 35, y: 16 }, { x: 75, y: 16 }],
    [],
  );
  assert.equal(pair.dx, -3);
  assert.equal(pair.dy, 0);
});

test("a press inside the slop is still a click", () => {
  assert.equal(movedPast(PRESS_PX - 1, 0), false);
  assert.equal(movedPast(PRESS_PX, 0), true);
});
