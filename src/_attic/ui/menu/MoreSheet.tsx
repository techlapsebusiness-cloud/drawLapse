import { useEffect, useRef } from "react";
import type { Chrome } from "../chrome/useChrome";
import { useUI } from "../store";
import { MenuRows } from "./MenuRows";
import { toggleRadialPref, useMenuContext } from "./useMenuContext";
import styles from "./menu.module.css";

export function MoreSheet({ chrome }: { chrome: Chrome }) {
  const ctx = useMenuContext(chrome);
  const setMoreOpen = useUI((s) => s.setMoreOpen);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = sheetRef.current;
    const focusable = node?.querySelector<HTMLElement>("[role='menuitem'], [role='switch']");
    focusable?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        setMoreOpen(false);
        event.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setMoreOpen]);

  return (
    <>
      <button
        type="button"
        className={styles.dim}
        aria-label="Close menu"
        onClick={() => setMoreOpen(false)}
      />
      <div ref={sheetRef} className={styles.sheet} role="menu" aria-label="File and canvas">
        <div className={styles.handle} aria-hidden="true" />
        <MenuRows ctx={ctx} onToggleRadial={toggleRadialPref} onActivate={() => setMoreOpen(false)} />
      </div>
    </>
  );
}
