import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// Static markup uses the server snapshot, which Zustand pins to the store's
// initial state. Force the client snapshot so setState is what the panel reads.
const react = createRequire(import.meta.url)("react") as typeof import("react");
const useSyncExternalStore = react.useSyncExternalStore;
react.useSyncExternalStore = ((subscribe, getSnapshot) =>
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot)) as typeof useSyncExternalStore;
import { ARCH_REGISTRY, searchPlaceholder } from "../../engine/stamps";
import type { DrawMode } from "../../engine/theme";
import type { Tool } from "../../engine/types";
import { useUI } from "../store";
import { ArchLibrary } from "./ArchLibrary";
import { OptionsPanel } from "./OptionsPanel";
import { panelContext } from "./panelContext";
import type { Chrome } from "./useChrome";

const TOOLS: readonly Tool[] = [
  "pen",
  "eraser",
  "hand",
  "select",
  "laser",
  "circle",
  "rect",
  "triangle",
  "diamond",
  "cylinder",
  "arrow",
  "note",
  "text",
  "frame",
  "stamp",
  "image",
];

const chrome = { xl: false } as Chrome;

function panelMarkup(tool: Tool, drawMode: DrawMode): string {
  useUI.setState({ tool, drawMode });
  return renderToStaticMarkup(createElement(OptionsPanel, { chrome, compactSelect: false }));
}

function contextCount(html: string): number {
  return html.match(/data-panel-context="/g)?.length ?? 0;
}

test("annotate and the eraser take the panel; every other tool opens the library", () => {
  assert.deepEqual(panelContext("eraser", "arch"), { kind: "eraser" });
  assert.deepEqual(panelContext("pen", "arch"), { kind: "pencil" });
  assert.deepEqual(panelContext("select", "arch"), { kind: "archLibrary" });
  assert.deepEqual(panelContext("arrow", "sketch"), { kind: "arrow" });
  assert.deepEqual(panelContext("arrow", "arch"), { kind: "arrow" });
});

test("res-27: the arrow tool shows route, line and heads above the library", () => {
  useUI.setState({ connectorRoute: "curve", connectorDashed: true, connectorEnds: "both" });
  const html = panelMarkup("arrow", "arch");
  const arrow = html.indexOf('aria-label="Arrow"');
  const library = html.indexOf(`placeholder="${searchPlaceholder(ARCH_REGISTRY)}"`);
  assert.ok(arrow >= 0 && library > arrow, "Arrow section sits above the library");
  for (const group of ["Route", "Line", "Heads"]) assert.match(html, new RegExp(`role="group" aria-label="${group}"`));
  const pressed = [...html.matchAll(/<button[^>]*aria-pressed="true"[^>]*>([^<]+)<\/button>/g)].map((m) => m[1]);
  for (const label of ["Curve", "Dashed", "Both"]) assert.ok(pressed.includes(label), label);
  for (const label of ["Straight", "Z", "Solid", "None", "End"]) assert.match(html, new RegExp(`>${label}</button>`));
  useUI.setState({ connectorRoute: "straight", connectorDashed: false, connectorEnds: "arrow" });
});

test("the panel renders at most one context", () => {
  for (const tool of TOOLS) {
    for (const drawMode of ["sketch", "arch"] as const) {
      const html = panelMarkup(tool, drawMode);
      const count = contextCount(html);
      assert.equal(count, 1, `${drawMode}/${tool} rendered ${count} contexts`);
      const kind = panelContext(tool, drawMode).kind;
      assert.match(html, new RegExp(`data-panel-context="${kind}"`));
    }
  }
});

test("the eraser takes the panel on its own", () => {
  const html = panelMarkup("eraser", "arch");
  assert.match(html, /Removes whole marks, shapes, and arrows/);
  assert.doesNotMatch(html, /Click a component, then click once to place it/);
  assert.match(html, /aria-label="Eraser mode"/);
});

test("the arch library is the registry, including its count", () => {
  const html = panelMarkup("select", "arch");
  const placeholder = searchPlaceholder(ARCH_REGISTRY);
  assert.ok(html.includes(`placeholder="${placeholder}"`), placeholder);
  assert.equal(html.match(/class="stamp"/g)?.length, ARCH_REGISTRY.length);
  assert.match(html, new RegExp(`class="groupCount">${ARCH_REGISTRY.filter((stamp) => stamp.group === "compute").length}`));
});

test("search filters the library and does not take focus", () => {
  const props = {
    chrome,
    color: "#f0ece4",
    tool: "select" as const,
    stamp: "hex" as const,
    archGroupFilter: null,
    setStamp: () => {},
    setTool: () => {},
  };
  const matched = renderToStaticMarkup(createElement(ArchLibrary, { ...props, initialQuery: "lb" }));
  assert.match(matched, /aria-label="Load Balancer"/);
  assert.doesNotMatch(matched, /aria-label="Postgres"/);
  assert.equal(matched.includes("autofocus"), false);
  const empty = renderToStaticMarkup(createElement(ArchLibrary, { ...props, initialQuery: "zzzz" }));
  assert.match(empty, /No component matches <strong>zzzz<\/strong>\. Try a shorter word, or the group name\./);
  assert.match(empty, /aria-label="Clear search"/);
});

test("group headers toggle and chips are buttons", () => {
  const props = {
    chrome,
    color: "#f0ece4",
    tool: "select" as const,
    stamp: "hex" as const,
    archGroupFilter: null,
    setStamp: () => {},
    setTool: () => {},
  };
  const open = renderToStaticMarkup(createElement(ArchLibrary, props));
  const chips = open.match(/data-arch-chip="/g) ?? [];
  assert.equal(chips.length, 5);
  const heads = [...open.matchAll(/<button\b[^>]*data-group="[^"]+"[^>]*>/g)].map((match) => match[0]);
  assert.equal(heads.length, 5);
  assert.ok(heads.every((tag) => tag.includes('aria-expanded="true"')));

  const collapsed = renderToStaticMarkup(
    createElement(ArchLibrary, { ...props, initialCollapsed: ["compute"] }),
  );
  const compute = [...collapsed.matchAll(/<button\b[^>]*>/g)]
    .map((match) => match[0])
    .find((tag) => tag.includes('data-group="compute"'));
  assert.ok(compute?.includes('aria-expanded="false"'));
  assert.doesNotMatch(collapsed, /aria-label="Client"/);

  const searching = renderToStaticMarkup(
    createElement(ArchLibrary, { ...props, initialQuery: "lb", initialCollapsed: ["compute"] }),
  );
  const computeWhileSearching = [...searching.matchAll(/<button\b[^>]*>/g)]
    .map((match) => match[0])
    .find((tag) => tag.includes('data-group="compute"'));
  assert.ok(computeWhileSearching?.includes('aria-expanded="true"'));
  assert.match(searching, /aria-label="Load Balancer"/);
});

test("the eraser does not show the component library", () => {
  const html = panelMarkup("eraser", "arch");
  assert.match(html, /Removes whole marks, shapes, and arrows/);
  assert.doesNotMatch(html, /Click a component, then click once to place it/);
  assert.doesNotMatch(html, /aria-label="Compute"/);
});
