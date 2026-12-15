import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { canUseRadial, radialIsActive } from "./policy.ts";

const phone = { pointer: "coarse" as const, width: 390, spanned: false };
const tablet = { pointer: "coarse" as const, width: 834, spanned: false };
const ipadPro = { pointer: "coarse" as const, width: 1366, spanned: false };
const fold = { pointer: "coarse" as const, width: 1768, spanned: true };
const foldFine = { pointer: "fine" as const, width: 1768, spanned: true };
const desktop = { pointer: "fine" as const, width: 1440, spanned: false };

test("radial is available on phone, tablet, iPad, and fold", () => {
  assert.equal(canUseRadial(phone), true);
  assert.equal(canUseRadial(tablet), true);
  assert.equal(canUseRadial(ipadPro), true);
  assert.equal(canUseRadial(fold), true);
  assert.equal(canUseRadial(foldFine), true);
  assert.equal(canUseRadial(desktop), false);
});

test("a fine-pointer window switches to the dock at the 1024px Expanded boundary", () => {
  assert.equal(canUseRadial({ pointer: "fine", width: 1023, spanned: false }), true);
  assert.equal(canUseRadial({ pointer: "fine", width: 1024, spanned: false }), false);
  assert.equal(canUseRadial({ pointer: "fine", width: 1099, spanned: false }), false);
});

test("unset preference defaults the widget on for those devices", () => {
  assert.equal(radialIsActive(null, phone), true);
  assert.equal(radialIsActive(null, tablet), true);
  assert.equal(radialIsActive(null, fold), true);
  assert.equal(radialIsActive(null, desktop), false);
});

test("settings can turn the widget off and back on", () => {
  assert.equal(radialIsActive(false, phone), false);
  assert.equal(radialIsActive(true, phone), true);
  assert.equal(radialIsActive(true, desktop), false);
});

test("bottom dock is gone from the tree and cannot steal hits while the widget is on", () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const toolbar = readFileSync(join(here, "../Toolbar.tsx"), "utf8");
  const css = readFileSync(join(here, "../chrome/chrome.module.css"), "utf8");
  assert.match(toolbar, /radialOn \? null : <BottomBar/);
  assert.match(css, /\[data-radial="on"\][\s\S]*?\.cluster[\s\S]*?pointer-events:\s*none/);
  assert.match(css, /\[data-radial="on"\][\s\S]*?\.cluster[\s\S]*?visibility:\s*hidden/);
});
