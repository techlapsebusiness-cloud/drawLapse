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
const { PanelHost } = await import("./PanelHost.tsx");
const { ArchLibrary, archColumns } = await import("./ArchLibrary.tsx");
const { chromeFrom, selectionInSheet } = await import("./useChrome.ts");

function chromeAt(width: number) {
  return chromeFrom({ width, height: 900, pointer: "fine", shortHeight: false, reduceMotion: false, creaseOffset: 0, spanned: false });
}

test("the options sheet renders at every class and no rail or overlay exists", () => {
  useUI.setState({ tool: "select", sheetSnap: "peek" });
  for (const width of [400, 800, 1280, 2560]) {
    const html = renderToStaticMarkup(createElement(PanelHost, { chrome: chromeAt(width) }));
    assert.match(html, /data-chrome-sheet=""/, `${width}px renders the sheet`);
    assert.match(html, /role="dialog"/);
    assert.doesNotMatch(html, /class="[^"]*\b(rail|overlay|tab)\b/, `${width}px has no rail or overlay`);
  }
  const css = readFileSync(new URL("./chrome.module.css", import.meta.url), "utf8");
  assert.doesNotMatch(css, /^\.(rail|overlay|tab)\b/m);
  assert.doesNotMatch(css, /rail-width/);
  assert.doesNotMatch(css, /box-shadow:\s*-14px/);
  const app = readFileSync(new URL("../../App.module.css", import.meta.url), "utf8");
  assert.doesNotMatch(app, /rail-width/);
});

test("selection controls sit in the sheet at Compact and Medium and float from Expanded", () => {
  assert.equal(selectionInSheet(chromeAt(400).sizeClass), true);
  assert.equal(selectionInSheet(chromeAt(800).sizeClass), true);
  assert.equal(selectionInSheet(chromeAt(1280).sizeClass), false);
  assert.equal(selectionInSheet(chromeAt(2560).sizeClass), false);
});

test("the Arch library uses three columns only at the Full snap", () => {
  assert.equal(archColumns("full"), 3);
  assert.equal(archColumns("half"), 2);
  assert.equal(archColumns("peek"), 2);
  const props = {
    chrome: chromeAt(1280),
    color: "#f0ece4",
    tool: "select" as const,
    stamp: "hex" as const,
    archGroupFilter: null,
    setStamp: () => {},
    setTool: () => {},
  };
  useUI.setState({ sheetSnap: "full" });
  assert.match(renderToStaticMarkup(createElement(ArchLibrary, props)), /data-cols="3"/);
  useUI.setState({ sheetSnap: "half" });
  const half = renderToStaticMarkup(createElement(ArchLibrary, { ...props, chrome: chromeAt(2560) }));
  assert.doesNotMatch(half, /data-cols="3"/);
  assert.match(half, /data-cols="2"/);
});
