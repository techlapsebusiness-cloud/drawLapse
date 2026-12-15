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
const { BottomBar } = await import("./BottomBar.tsx");
const { ACTIVE_GRID_TOOLS } = await import("./ToolChip.tsx");
const { MORE_MENU, visibleRows } = await import("../menu/moreMenu.ts");
const { chromeFrom } = await import("./useChrome.ts");
const { PinnedPlay, ToolRing } = await import("../radial/ToolRing.tsx");

function chromeAt(width: number, pointer: "coarse" | "fine" = "coarse") {
  return chromeFrom({ width, height: 900, pointer, shortHeight: false, reduceMotion: false, creaseOffset: 0, spanned: false });
}

function controls(width: number, pointer: "coarse" | "fine" = "coarse"): string[] {
  const html = renderToStaticMarkup(
    createElement(BottomBar, { chrome: chromeAt(width, pointer), barRef: null, onPickTool: () => {} }),
  );
  return [...html.matchAll(/<button\b[^>]*>/g)].map((m) => m[0]);
}

function label(tag: string): string {
  const raw = /aria-label="([^"]*)"/.exec(tag)?.[1] ?? /title="([^"]*)"/.exec(tag)?.[1] ?? "";
  return raw.split(" — ")[0] ?? raw;
}

test("Compact has five 44px slots: Undo, Play, active tool, Tools, More", () => {
  useUI.setState({ tool: "eraser", livePlaying: true, moreOpen: false });
  const tags = controls(390);
  assert.equal(tags.length, 5);
  assert.deepEqual(tags.map(label), ["Undo", "Pause live diagram", "Eraser", "Tools", "More"]);
  assert.equal(chromeAt(390).target, 44);
  useUI.setState({ tool: "pen" });
  assert.equal(label(controls(390)[2] ?? ""), "Pencil", "slot 3 reads out the active tool");
  assert.ok(ACTIVE_GRID_TOOLS.includes("pen") && ACTIVE_GRID_TOOLS.includes("eraser"));
});

test("Medium has eight slots, and Steps and the command key stay hidden below Expanded", () => {
  useUI.setState({ tool: "pen", livePlaying: false, moreOpen: false });
  const tags = controls(800);
  assert.deepEqual(tags.map(label), [
    "Undo",
    "Redo",
    "Play live diagram",
    "Pencil",
    "Eraser",
    "Select tools",
    "Ink options",
    "More",
  ]);
  assert.equal(tags.length, 8);
  assert.ok(tags.every((tag) => !/Build-up steps|Commands/.test(tag)));
});

test("Expanded keeps the full dock with zoom, Steps and the command key", () => {
  useUI.setState({ tool: "pen" });
  const tags = controls(1280, "fine");
  assert.ok(tags.length > 8);
  assert.ok(tags.some((tag) => tag.includes('title="Build-up steps"')));
  assert.ok(tags.some((tag) => tag.includes('title="Zoom"')));
});

test("Redo and zoom move into More below Expanded", () => {
  const ctx = {
    dirty: false,
    canFocusPath: false,
    pathFocusOn: false,
    tool: "pen",
    helpOpen: false,
    searchOpen: false,
    radialPref: null,
    canRadial: true,
    redoEnabled: true,
  };
  const compactIds = visibleRows(MORE_MENU, { ...ctx, compact: true, zoomInMore: true }).map((row) =>
    "id" in row ? row.id : "",
  );
  assert.ok(compactIds.includes("redo"));
  assert.ok(compactIds.includes("zoom-fit"));
  const wideIds = visibleRows(MORE_MENU, { ...ctx, compact: false, zoomInMore: false }).map((row) =>
    "id" in row ? row.id : "",
  );
  assert.ok(!wideIds.includes("redo"));
  assert.ok(!wideIds.includes("zoom-fit"));
});

test("with the radial on and the ring closed, exactly one Play control is on screen", () => {
  const fit = { radius: 120, start: 0, sweep: 360, angles: [], inward: 180 } as never;
  const noop = () => {};
  const rotate = { onPointerDown: noop, onPointerMove: noop, onPointerUp: noop, onPointerCancel: noop, consumeClick: () => false };
  const ringProps = {
    homeOffset: 0,
    fit,
    closing: false,
    spinning: false,
    blooming: false,
    reduceMotion: false,
    rotatorRef: null,
    rotateHandlers: rotate,
    onPick: noop,
    onMore: noop,
  };
  for (const playing of [true, false]) {
    useUI.setState({ livePlaying: playing });
    const closed = renderToStaticMarkup(
      createElement("div", null, createElement(ToolRing, { ...ringProps, open: false }), createElement(PinnedPlay, { fit, ringShown: false })),
    );
    const plays = closed.match(/aria-label="(Play|Pause) live diagram"/g) ?? [];
    assert.equal(plays.length, 1);
    assert.match(closed, new RegExp(`aria-pressed="${playing}"`));
  }
  const open = renderToStaticMarkup(createElement(PinnedPlay, { fit, ringShown: true }));
  assert.equal(open, "");
});

test("res-29: at Large and XL, Export carries a caret that opens Video", () => {
  useUI.setState({ tool: "pen", livePlaying: false, moreOpen: false, exportOpen: false });
  for (const width of [1600, 2200]) {
    const html = renderToStaticMarkup(
      createElement(BottomBar, { chrome: chromeAt(width, "fine"), barRef: null, onPickTool: () => {} }),
    );
    assert.doesNotMatch(html, />Export video</, "no separate text button");
    const caret = /<button[^>]*class="exportCaret"[^>]*>/.exec(html)?.[0] ?? "";
    assert.match(caret, /aria-label="Export video"/);
    assert.match(html, /<span class="split"><button[^>]*>Export<\/button><button[^>]*class="exportCaret"/);
  }
  const css = readFileSync(new URL("./chrome.module.css", import.meta.url), "utf8");
  const rule = /\n\.exportCaret \{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(rule, /width: var\(--chrome-target, 36px\)/);
  assert.match(rule, /height: var\(--chrome-target, 36px\)/);
});
