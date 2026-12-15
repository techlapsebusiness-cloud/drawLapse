import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import test from "node:test";
import { shouldFlip } from "./SelectionBar.tsx";

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), "utf8");

function cssFiles(dir: URL, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const url = new URL(name, dir);
    if (statSync(url).isDirectory()) cssFiles(new URL(`${name}/`, dir), out);
    else if (name.endsWith(".css")) out.push(url.pathname);
  }
  return out;
}

/** Removes every `@media (...)` block whose query includes `needle`, matching braces. */
function stripMedia(css: string, needle: string): string {
  let out = "";
  let i = 0;
  while (i < css.length) {
    const at = css.indexOf("@media", i);
    if (at < 0) break;
    const open = css.indexOf("{", at);
    if (open < 0) break;
    out += css.slice(i, at);
    let depth = 1;
    let j = open + 1;
    while (j < css.length && depth > 0) {
      if (css[j] === "{") depth++;
      else if (css[j] === "}") depth--;
      j++;
    }
    if (!css.slice(at, open).includes(needle)) out += css.slice(at, j);
    i = j;
  }
  return out + css.slice(i);
}

test("res-47: selection bar flips above when its measured height would reach the chrome", () => {
  assert.equal(shouldFlip(500, 44, 800, 200), false);
  assert.equal(shouldFlip(540, 44, 800, 200), true);
  assert.equal(shouldFlip(540, 0, 800, 200), false, "unmeasured bar keeps the below placement");
  assert.equal(shouldFlip(560, 120, 800, 100), true);
});

test("res-42: toolbar observes its border box so safe-area padding updates --chrome-bottom", () => {
  assert.match(read("./Toolbar.tsx"), /ro\.observe\(el, \{ box: "border-box" \}\)/);
});

test("res-43: short landscape trims dock padding to the bottom inset", () => {
  const css = read("./chrome/chrome.module.css");
  const block = css.slice(css.indexOf("@media (max-height: 560px)"));
  assert.match(block, /\.bar\[data-mode="bleed"\] \{\s*padding-bottom: env\(safe-area-inset-bottom, 0px\);\s*\}/);
  assert.match(block, /\.bar\[data-mode="bleed"\] \.cluster \{\s*padding-top: 0;\s*padding-bottom: 0;\s*\}/);
});

test("res-44: segmented options and the notice dismiss meet --chrome-target", () => {
  const chrome = read("./chrome/chrome.module.css");
  const seg = chrome.match(/\n\.seg \{([^}]*)\}/)?.[1] ?? "";
  assert.match(seg, /min-width: var\(--chrome-target, 36px\)/);
  const app = read("../App.module.css");
  assert.match(app, /\.notice \{[^}]*top: calc\(16px \+ env\(safe-area-inset-top, 0px\)\)/);
  const btn = app.match(/\.notice button \{([^}]*)\}/)?.[1] ?? "";
  assert.match(btn, /min-width: var\(--chrome-target, 36px\)/);
  assert.match(btn, /min-height: var\(--chrome-target, 36px\)/);
});

test("res-20: every :hover tint is guarded by a hover-capable media query", () => {
  const files = [...cssFiles(new URL("./", import.meta.url)), new URL("../App.module.css", import.meta.url).pathname];
  for (const file of files) {
    const bare = stripMedia(readFileSync(file, "utf8"), "hover: hover");
    assert.doesNotMatch(bare, /:hover/, file);
  }
});

test("laptop: from Expanded the options sheet is capped and centred instead of spanning the window", () => {
  const css = read("./chrome/chrome.module.css");
  const block = css.match(/@media \(min-width: 1024px\) \{\s*\.sheet \{([^}]*)\}/)?.[1] ?? "";
  assert.match(block, /max-width: 560px/);
  assert.match(block, /margin-inline: auto/);
});

test("res-33: play glyph is box-centred with a single 1px optical nudge", () => {
  assert.match(read("./icons.tsx"), /d="M6\.8 5\.6v12\.8L17\.2 12Z"/);
  assert.match(read("./Toolbar.module.css"), /\.playGlyph \{\s*transform: translateX\(1px\);\s*\}/);
});
