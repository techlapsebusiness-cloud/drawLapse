import assert from "node:assert/strict";
import test from "node:test";
import { ICONS } from "../assets/icons/icons.ts";
import { COMPONENTS } from "../data/components.ts";
import { pickerIcons, UI_ICONS } from "./pickerIcons.ts";

test("the icon picker is the registry minus UI icons, plus none", () => {
  const icons = pickerIcons();
  assert.equal(icons[0], null);
  assert.equal(icons.includes("select"), false);
  assert.equal(icons.includes("pencil"), false);
  assert.equal(icons.includes("delete"), false);
  assert.equal(icons.includes("kafka"), true);
  assert.equal(icons.includes("postgres"), true);
  for (const name of Object.keys(ICONS)) {
    assert.equal(icons.includes(name as keyof typeof ICONS), !UI_ICONS.has(name), name);
  }
});

test("every component icon is registered and offered by the picker", () => {
  const icons = new Set(pickerIcons());
  for (const component of COMPONENTS) {
    assert.equal(Object.prototype.hasOwnProperty.call(ICONS, component.icon), true, component.icon);
    assert.equal(icons.has(component.icon as keyof typeof ICONS), true, component.icon);
  }
});
