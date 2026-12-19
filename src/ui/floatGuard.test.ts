import assert from "node:assert/strict";
import test from "node:test";
import { guardPointerDown, isPickerOpen, setPickerEl, setPickerOpen, setToolbarEl } from "./floatGuard.ts";

test("a toolbar click does not close the picker", () => {
  const trigger = { nodeType: 1 };
  const canvas = { nodeType: 1 };
  const toolbar = { contains: (node: unknown) => node === trigger } as unknown as HTMLElement;
  const picker = { contains: () => false } as unknown as HTMLElement;
  setToolbarEl(toolbar);
  setPickerEl(picker);
  setPickerOpen(true);
  guardPointerDown(trigger as unknown as EventTarget);
  assert.equal(isPickerOpen(), true);
  guardPointerDown(canvas as unknown as EventTarget);
  assert.equal(isPickerOpen(), false);
  setToolbarEl(null);
  setPickerEl(null);
});
