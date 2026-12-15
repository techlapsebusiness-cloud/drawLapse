import assert from "node:assert/strict";
import test from "node:test";
import { barModeFor, chromeFrom, type PointerKind } from "./useChrome.ts";

function at(width: number, pointer: PointerKind = "fine") {
  return chromeFrom({ width, height: 900, pointer, shortHeight: false, reduceMotion: false, creaseOffset: 0, spanned: false });
}

test("each width lands in its RESPONSIVE.md device class", () => {
  assert.equal(at(390, "coarse").sizeClass, "compact");
  assert.equal(at(599, "coarse").sizeClass, "compact");
  assert.equal(at(600, "coarse").sizeClass, "medium");
  assert.equal(at(1023, "coarse").sizeClass, "medium");
  assert.equal(at(1024).sizeClass, "expanded");
  assert.equal(at(1439).sizeClass, "expanded");
  assert.equal(at(1440).sizeClass, "large");
  assert.equal(at(1919).sizeClass, "large");
  assert.equal(at(1920).sizeClass, "xl");
  assert.equal(at(2560).sizeClass, "xl");
});

test("Compact and Medium use 44px targets and the bleed bar", () => {
  for (const chrome of [at(390, "coarse"), at(800, "coarse"), at(800, "fine")]) {
    assert.equal(chrome.target, 44);
    assert.equal(chrome.barMode, "bleed");
    assert.equal(chrome.showKeys, false);
    assert.equal(chrome.inlineCluster, false);
  }
});

test("Expanded branches on pointer: 44px for any-pointer coarse, 36px for fine", () => {
  const coarse = at(1280, "coarse");
  const fine = at(1280, "fine");
  assert.equal(coarse.sizeClass, "expanded");
  assert.equal(fine.sizeClass, "expanded");
  assert.equal(coarse.target, 44);
  assert.equal(fine.target, 36);
  assert.equal(fine.barMode, "floating");
  assert.equal(fine.showKeys, false);
});

test("Large and XL keep 36px targets and add key badges and the inline cluster", () => {
  for (const chrome of [at(1440), at(2560)]) {
    assert.equal(chrome.target, 36);
    assert.equal(chrome.showKeys, true);
    assert.equal(chrome.inlineCluster, true);
  }
  assert.equal(at(2560).xl, true);
  assert.equal(at(1440).xl, false);
});

test("the bar floats from 1024px with a fine pointer", () => {
  assert.equal(barModeFor(1023, "fine"), "bleed");
  assert.equal(barModeFor(1024, "fine"), "floating");
  assert.equal(barModeFor(1600, "coarse"), "bleed");
});
