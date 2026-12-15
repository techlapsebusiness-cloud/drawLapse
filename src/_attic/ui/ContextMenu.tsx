import { useEffect, useLayoutEffect, useRef } from "react";
import { useUI } from "./store";
import { MenuRows } from "./menu/MenuRows";
import { useMenuContext, toggleRadialPref } from "./menu/useMenuContext";
import { useChrome } from "./chrome/useChrome";
import type { MenuRow } from "./menu/moreMenu";
import styles from "./menu/menu.module.css";

const SELECTION_ROWS: MenuRow[] = [
  { kind: "section", label: "Edit" },
  { kind: "action", id: "cut", icon: "cut", label: "Cut", shortcut: "⌘X" },
  { kind: "action", id: "copy", icon: "copy", label: "Copy", shortcut: "⌘C" },
  { kind: "action", id: "paste", icon: "paste", label: "Paste", shortcut: "⌘V" },
  { kind: "action", id: "duplicate", icon: "copy", label: "Duplicate", shortcut: "⌘D" },
  { kind: "action", id: "delete", icon: "delete", label: "Delete" },
  { kind: "section", label: "Arrange" },
  { kind: "action", id: "group", icon: "group", label: "Group", shortcut: "⌘G" },
  { kind: "action", id: "ungroup", icon: "ungroup", label: "Ungroup", shortcut: "⌘⇧G" },
  { kind: "action", id: "front", icon: "front", label: "Bring to front" },
  { kind: "action", id: "back", icon: "back", label: "Send to back" },
  { kind: "action", id: "lock", icon: "lock", label: "Lock / unlock" },
  { kind: "action", id: "focus", icon: "focus", label: "Focus path" },
];

const CANVAS_ROWS: MenuRow[] = [
  { kind: "section", label: "Canvas" },
  { kind: "action", id: "paste", icon: "paste", label: "Paste", shortcut: "⌘V" },
  { kind: "action", id: "select-all", icon: "select", label: "Select all", shortcut: "⌘A" },
  { kind: "action", id: "zoom-fit", icon: "zoom", label: "Zoom to fit" },
  { kind: "action", id: "grid", icon: "grid", label: "Toggle grid" },
];

export function ContextMenu() {
  const menu = useUI((s) => s.contextMenu);
  const setContextMenu = useUI((s) => s.setContextMenu);
  const chrome = useChrome();
  const ctx = useMenuContext(chrome);
  const ref = useRef<HTMLDivElement>(null);
  const coarse = chrome.anyPointerCoarse;

  useEffect(() => {
    if (!menu) return;
    const onDown = (event: PointerEvent): void => {
      if (ref.current?.contains(event.target as Node)) return;
      setContextMenu(null);
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [menu, setContextMenu]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !menu || coarse) return;
    const rect = el.getBoundingClientRect();
    let x = menu.x;
    let y = menu.y;
    if (x + rect.width > window.innerWidth - 8) x = Math.max(8, window.innerWidth - rect.width - 8);
    if (y + rect.height > window.innerHeight - 8) y = Math.max(8, window.innerHeight - rect.height - 8);
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
  }, [menu, coarse]);

  if (!menu) return null;
  const items = menu.kind === "selection" ? SELECTION_ROWS : CANVAS_ROWS;

  if (coarse) {
    return (
      <>
        <button type="button" className={styles.dim} aria-label="Close menu" onClick={() => setContextMenu(null)} />
        <div ref={ref} className={styles.sheet} role="menu" aria-label="Canvas">
          <div className={styles.handle} aria-hidden="true" />
          <MenuRows ctx={ctx} items={items} onToggleRadial={toggleRadialPref} onActivate={() => setContextMenu(null)} />
        </div>
      </>
    );
  }

  return (
    <div
      ref={ref}
      className={styles.popover}
      role="menu"
      aria-label="Canvas"
      style={{ left: menu.x, top: menu.y }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <MenuRows ctx={ctx} items={items} onToggleRadial={toggleRadialPref} onActivate={() => setContextMenu(null)} />
    </div>
  );
}
