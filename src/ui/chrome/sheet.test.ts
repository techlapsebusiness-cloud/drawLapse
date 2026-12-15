import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const react = createRequire(import.meta.url)("react") as typeof import("react");
const useSyncExternalStore = react.useSyncExternalStore;
react.useSyncExternalStore = ((subscribe, getSnapshot) =>
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot)) as typeof useSyncExternalStore;

const g = globalThis as Record<string, unknown>;
g.window ??= { innerHeight: 900, matchMedia: () => ({ matches: false }) };

const { useUI } = await import("../store.ts");
const { PanelHost, PEEK_H, SHEET_SNAP_TRANSITION, clampSheet, pickSnap, snapPx } = await import("./PanelHost.tsx");
const { toolsSlotSnap } = await import("./BottomBar.tsx");
const { chromeFrom } = await import("./useChrome.ts");

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), "utf8");

/** Splits a stylesheet into its `@media (prefers-reduced-motion: …)` blocks and everything else. */
function splitReducedMotion(css: string): { rest: string; reduced: string } {
  let rest = "";
  let reduced = "";
  let i = 0;
  while (i < css.length) {
    const at = css.indexOf("@media (prefers-reduced-motion", i);
    if (at < 0) {
      rest += css.slice(i);
      break;
    }
    rest += css.slice(i, at);
    let depth = 0;
    let j = css.indexOf("{", at);
    for (; j < css.length; j++) {
      if (css[j] === "{") depth++;
      else if (css[j] === "}" && --depth === 0) break;
    }
    reduced += css.slice(at, j + 1);
    i = j + 1;
  }
  return { rest, reduced };
}

const withoutReducedMotion = (css: string): string => splitReducedMotion(css).rest;
const reducedBlocks = (css: string): string => splitReducedMotion(css).reduced;

const MOTION_FILES = ["./chrome.module.css", "../menu/menu.module.css", "../SelectionBar.module.css"];

test("Peek is 88px and the snap points use it", () => {
  assert.equal(PEEK_H, 88);
  assert.equal(snapPx("peek", false, 900, 44), 88);
  assert.equal(snapPx("half", false, 900, 44), 405);
  assert.equal(snapPx("full", false, 900, 44), 792);
  assert.equal(snapPx("full", true, 400, 44), 180, "short height caps at Half");
});

test("a strong downward flick from Peek hides the sheet and the Tools slot brings it back to Peek", () => {
  assert.equal(pickSnap(PEEK_H, -1.2, false, 900, 44), "hidden");
  assert.equal(pickSnap(50, 0, false, 900, 44), "hidden");
  assert.equal(pickSnap(PEEK_H, 0, false, 900, 44), "peek");
  assert.equal(toolsSlotSnap("hidden"), "peek");
  assert.equal(toolsSlotSnap("peek"), "half");
});

test("the hidden sheet keeps its handle and makes the body inert", () => {
  const chrome = chromeFrom({ width: 390, height: 900, pointer: "coarse", shortHeight: false, reduceMotion: false, creaseOffset: 0, spanned: false });
  useUI.setState({ tool: "select", sheetSnap: "hidden" });
  const hidden = renderToStaticMarkup(createElement(PanelHost, { chrome }));
  assert.match(hidden, /data-snap="hidden"/);
  assert.match(hidden, /aria-label="Show options"/);
  assert.match(hidden, /<div class="body" inert="">/);
  useUI.setState({ sheetSnap: "peek" });
  const peek = renderToStaticMarkup(createElement(PanelHost, { chrome }));
  assert.doesNotMatch(peek, /inert/);
  assert.match(peek, /height:88px/);
});

test("the sheet drag is clamped and snaps with a damped 180ms ease-out", () => {
  assert.equal(clampSheet(-40, 44, 792), 44);
  assert.equal(clampSheet(900, 44, 792), 792);
  assert.equal(clampSheet(300, 44, 792), 300);
  assert.equal(SHEET_SNAP_TRANSITION, "height 180ms ease-out");
  const src = read("./PanelHost.tsx");
  assert.doesNotMatch(src, /ELASTIC|rubber|RUBBER|cubic-bezier/);
  assert.match(src, /:\s*SHEET_SNAP_TRANSITION/);
});

test("chrome motion stays within 150-200ms ease-out with no overshoot", () => {
  for (const file of MOTION_FILES) {
    const css = withoutReducedMotion(read(file));
    for (const match of css.matchAll(/(\d+(?:\.\d+)?)(ms|s)\b/g)) {
      const ms = match[2] === "s" ? Number(match[1]) * 1000 : Number(match[1]);
      assert.ok(ms >= 150 && ms <= 200, `${file}: ${match[0]}`);
    }
    for (const match of css.matchAll(/cubic-bezier\(([^)]*)\)/g)) {
      const [, y1, , y2] = (match[1] ?? "").split(",").map(Number);
      assert.ok(y1! >= 0 && y1! <= 1 && y2! >= 0 && y2! <= 1, `${file}: ${match[0]}`);
    }
    for (const match of css.matchAll(/transition:\s*([^;]+);/g)) {
      const value = match[1] ?? "";
      if (value.trim() === "none") continue;
      assert.match(value, /ease-out/, `${file}: ${value}`);
      assert.doesNotMatch(value, /\bease(?!-out)\b|ease-in\b/, `${file}: ${value}`);
    }
  }
  assert.match(read("./chrome.module.css"), /\.bar \{[^}]*transition: opacity 180ms ease-out, transform 180ms ease-out;/);
});

test("reduced motion keeps only a 120ms opacity fade on chrome, with no transform", () => {
  for (const file of ["./chrome.module.css", "../menu/menu.module.css"]) {
    const reduced = reducedBlocks(read(file));
    assert.match(reduced, /transition: opacity 120ms;/, file);
    assert.doesNotMatch(reduced, /transform|transition-duration/, file);
  }
});

test("the sheet and the floating bar respect safe-area insets", () => {
  const css = read("./chrome.module.css");
  const sheet = /\.sheet \{([^}]*)\}/.exec(css)?.[1] ?? "";
  for (const side of ["left", "right", "bottom"]) {
    assert.match(sheet, new RegExp(`env\\(safe-area-inset-${side}`), side);
  }
  const floating = /\.bar\[data-mode="floating"\] \{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(floating, /env\(safe-area-inset-bottom/);
});
