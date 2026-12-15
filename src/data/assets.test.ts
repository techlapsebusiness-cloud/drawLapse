import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ICONS, ICON_STROKE, ICON_VIEWBOX } from "../assets/icons/icons.ts";
import { COMPONENT_GROUPS, COMPONENTS } from "./components.ts";

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), "utf8");

test("icons and the component registry are pure data with no imports", () => {
  for (const file of ["../assets/icons/icons.ts", "./components.ts"]) {
    assert.doesNotMatch(read(file), /^\s*import\s/m, file);
  }
});

test("every icon is an outline path on the 24px viewBox at 1.6px", () => {
  assert.equal(ICON_VIEWBOX, "0 0 24 24");
  assert.equal(ICON_STROKE, 1.6);
  for (const [name, d] of Object.entries(ICONS)) {
    assert.match(d, /^M/, name);
    assert.doesNotMatch(d, /fill/i, name);
  }
});

test("the registry matches PROJECT.md group by group", () => {
  const brief = read("../../PROJECT.md");
  for (const group of COMPONENT_GROUPS) {
    const row = brief.match(new RegExp(`\\| \\*\\*${group.label}\\*\\* \\| ([^|]+) \\|`))?.[1] ?? "";
    const names = row.split(",").map((s) => s.trim()).filter(Boolean);
    assert.deepEqual(
      COMPONENTS.filter((c) => c.group === group.id).map((c) => c.name),
      names,
      group.label,
    );
  }
  assert.equal(new Set(COMPONENTS.map((c) => c.icon)).size, COMPONENTS.length, "icon keys are unique");
});
