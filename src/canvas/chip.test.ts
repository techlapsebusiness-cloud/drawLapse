import assert from "node:assert/strict";
import test from "node:test";
import { chipDetailY, chipIconBox, chipSwatch, chipTitleX, chipTitleY } from "./chip.ts";
import { NODE_H, type Node } from "./scene.ts";

function node(partial: Pick<Node, "icon" | "detail">): Node {
  return { type: "node", id: "n", x: 80, y: 140, kind: "basic", title: "API", ...partial };
}

test("no icon starts the title at x+24, and an icon starts it at x+44", () => {
  const plain = node({ icon: null, detail: "" });
  const named = node({ icon: "server", detail: "go · 6 pods" });
  assert.equal(chipTitleX(plain), plain.x + 24);
  assert.equal(chipTitleX(named), named.x + 44);
  assert.equal(chipIconBox(plain), null);
  assert.equal(chipIconBox(named)?.x, named.x + 24);
  assert.equal(chipIconBox(named)?.s, 13);
});

test("no detail centres the title, and a detail holds it high", () => {
  const bare = node({ icon: "rect", detail: "  " });
  const full = node({ icon: "server", detail: "go · 6 pods" });
  assert.equal(chipTitleY(bare), bare.y + NODE_H / 2);
  assert.equal(chipDetailY(bare), null);
  assert.equal(chipTitleY(full), full.y + 11);
  assert.equal(chipDetailY(full), full.y + 22);
});

test("the kind swatch is 6px at x+10, centred in the chip", () => {
  const n = node({ icon: null, detail: "" });
  assert.deepEqual(chipSwatch(n), { x: n.x + 10, y: n.y + 12, s: 6 });
});
