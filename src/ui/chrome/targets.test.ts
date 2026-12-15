import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import test from "node:test";

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), "utf8");

/** Joins the declaration bodies of every top-level rule whose selector list contains `selector`. */
function ruleBody(css: string, selector: string): string {
  const re = /(^|\n)([^{}@]*?)\{([^{}]*)\}/g;
  const bodies = [...css.matchAll(re)]
    .filter((m) => m[2].split(",").map((s) => s.trim()).includes(selector))
    .map((m) => m[3]);
  if (bodies.length === 0) throw new Error(`no rule for ${selector}`);
  return bodies.join("\n");
}

function walk(dir: URL, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const url = new URL(name, dir);
    if (statSync(url).isDirectory()) walk(new URL(`${name}/`, dir), out);
    else if (/\.tsx?$/.test(name) && !name.endsWith(".test.ts")) out.push(readFileSync(url, "utf8"));
  }
  return out;
}

test("res-01: panel controls size to --chrome-target", () => {
  const css = read("./chrome.module.css");
  for (const sel of [".seg", ".modeBtn", ".archSearch", ".sizeRow"]) {
    assert.match(ruleBody(css, sel), /height: var\(--chrome-target, 36px\)/, sel);
  }
  assert.match(ruleBody(css, ".menuItem"), /height: var\(--chrome-target, 36px\)/);
  const clear = ruleBody(css, ".archClear");
  assert.match(clear, /width: var\(--chrome-target, 36px\)/);
  assert.match(clear, /height: var\(--chrome-target, 36px\)/);
  assert.match(ruleBody(css, ".archLibrary"), /--row-h: var\(--chrome-target, 36px\)/);
});

test("res-01: swatch and nib pad their hit area to --chrome-target", () => {
  const css = read("./chrome.module.css");
  const pad = ruleBody(css, ".swatch::after");
  assert.equal(pad, ruleBody(css, ".nib::after"));
  assert.match(pad, /width: max\(100%, var\(--chrome-target, 36px\)\)/);
  assert.match(pad, /height: max\(100%, var\(--chrome-target, 36px\)\)/);
  assert.match(ruleBody(css, ".swatch"), /position: relative/);
});

test("res-01: selection bar buttons pad their hit area to --chrome-target", () => {
  const css = read("../SelectionBar.module.css");
  for (const sel of [".colorChip", ".textColor", ".swatch", ".iconBtn", ".segBtn", "button.action"]) {
    assert.match(ruleBody(css, `${sel}::after`), /max\(100%, var\(--chrome-target, 36px\)\)/, sel);
  }
  assert.match(ruleBody(css, "label.action"), /min-height: var\(--chrome-target, 36px\)/);
});

test("res-19: coarse sizing uses any-pointer", () => {
  for (const rel of ["./chrome.module.css", "../SelectionBar.module.css", "../ExportDialog.module.css"]) {
    const css = read(rel);
    assert.doesNotMatch(css, /\(pointer: coarse\)/, rel);
    assert.match(css, /\(any-pointer: coarse\)/, rel);
  }
  assert.doesNotMatch(read("../ports/ports.module.css"), /\(pointer: coarse\)/);
  assert.match(read("../ports/PortsOverlay.tsx"), /useFlag\("\(any-pointer: coarse\)"\)/);
  assert.match(read("../../engine/placeSize.ts"), /\(any-pointer: coarse\)/);
  assert.match(read("../../engine/textStyle.ts"), /\(any-pointer: coarse\)/);
});

test("mech-06: no element in src/ui hides itself with a dynamic aria-hidden", () => {
  for (const src of walk(new URL("../", import.meta.url))) {
    assert.doesNotMatch(src, /aria-hidden=\{/);
  }
});
