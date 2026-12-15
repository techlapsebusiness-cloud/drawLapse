import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { trapFocus } from "./useFocusTrap.ts";

type Fake = { name: string; focus: () => void };

function fakeDom(names: string[]) {
  const doc = {
    activeElement: null as unknown,
    handler: null as ((event: KeyboardEvent) => void) | null,
    addEventListener(_type: string, fn: (event: KeyboardEvent) => void) {
      doc.handler = fn;
    },
    removeEventListener() {
      doc.handler = null;
    },
  };
  const make = (name: string): Fake => {
    const el: Fake = { name, focus: () => (doc.activeElement = el) };
    return el;
  };
  const opener = make("opener");
  const items = names.map(make);
  const container = {
    focus: () => {},
    querySelectorAll: () => items,
    contains: (node: unknown) => items.includes(node as Fake),
  };
  const tab = (shiftKey = false): boolean => {
    let prevented = false;
    doc.handler?.({ key: "Tab", shiftKey, preventDefault: () => (prevented = true) } as KeyboardEvent);
    return prevented;
  };
  return { doc, opener, items, container, tab };
}

const name = (value: unknown): string => (value as Fake | null)?.name ?? "none";

test("the trap focuses the first control, cycles Tab both ways, and restores the opener", () => {
  const dom = fakeDom(["close", "page", "video", "download"]);
  dom.opener.focus();
  const release = trapFocus(dom.container, dom.doc);
  assert.equal(name(dom.doc.activeElement), "close");

  dom.items[3]!.focus();
  assert.equal(dom.tab(), true);
  assert.equal(name(dom.doc.activeElement), "close", "Tab from the last wraps to the first");

  assert.equal(dom.tab(true), true);
  assert.equal(name(dom.doc.activeElement), "download", "Shift+Tab from the first wraps to the last");

  dom.items[1]!.focus();
  assert.equal(dom.tab(), false, "Tab in the middle is left to the browser");

  release();
  assert.equal(name(dom.doc.activeElement), "opener");
  assert.equal(dom.doc.handler, null);
});

test("focus that escapes the container is pulled back in", () => {
  const dom = fakeDom(["a", "b"]);
  const release = trapFocus(dom.container, dom.doc);
  dom.opener.focus();
  assert.equal(dom.tab(), true);
  assert.equal(name(dom.doc.activeElement), "a");
  release();
});

test("every modal and the Full sheet use the shared trap", () => {
  for (const file of ["ExportDialog.tsx", "SettingsDialog.tsx", "ShortcutsModal.tsx", "AccountSheet.tsx", "DocumentsSheet.tsx", "chrome/PanelHost.tsx"]) {
    const src = readFileSync(new URL(`./${file}`, import.meta.url), "utf8");
    assert.match(src, /useFocusTrap\(/, file);
  }
  const sheet = readFileSync(new URL("./chrome/PanelHost.tsx", import.meta.url), "utf8");
  assert.match(sheet, /useFocusTrap\(sheetRef, modal\)/);
});
