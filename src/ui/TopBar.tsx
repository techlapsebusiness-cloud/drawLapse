import { useEffect, useRef, useSyncExternalStore } from "react";
import { canRedo, canUndo, redo, subscribeHistory, undo } from "../canvas/history";
import { Icon } from "./Icon";
import { COMING, SAVE_LABEL } from "./shellConfig";
import { useUI } from "./store";
import styles from "./shell.module.css";

function Coming({ label, title, icon, showLabel }: { label: string; title: string; icon: Parameters<typeof Icon>[0]["name"]; showLabel?: boolean }) {
  return (
    <button type="button" className={styles.btn} aria-disabled="true" aria-label={label} title={title}>
      <Icon name={icon} />
      {showLabel ? <span className={styles.label}>{label}</span> : null}
    </button>
  );
}

function AppMenu() {
  const open = useUI((s) => s.menuOpen);
  const setOpen = useUI((s) => s.setMenuOpen);
  const openAccount = useUI((s) => s.setAccountOpen);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent): void => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent): void => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [open, setOpen]);

  return (
    <div className={styles.menuWrap} ref={wrapRef}>
      <button type="button" className={styles.btn} aria-label="Menu" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="menu" />
      </button>
      {open ? (
        <div className={styles.menu} role="menu">
          <button type="button" role="menuitem" className={`${styles.btn} ${styles.menuItem}`} onClick={() => openAccount(true)}>
            <Icon name="account" />
            Account
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function TopBar() {
  const saveState = useUI((s) => s.saveState);
  const undoable = useSyncExternalStore(subscribeHistory, canUndo);
  const redoable = useSyncExternalStore(subscribeHistory, canRedo);

  return (
    <header className={styles.top}>
      <AppMenu />
      <span className={styles.name}>Untitled</span>
      <span className={styles.saved} data-state={saveState} role="status">
        {SAVE_LABEL[saveState]}
      </span>
      <button type="button" className={styles.btn} aria-label="Undo" title="Undo (⌘Z)" disabled={!undoable} onClick={() => undo()}>
        <Icon name="undo" />
      </button>
      <button type="button" className={styles.btn} aria-label="Redo" title="Redo (⇧⌘Z)" disabled={!redoable} onClick={() => redo()}>
        <Icon name="redo" />
      </button>
      <Coming label="Snap" title={COMING.snap} icon="grid" />
      <span className={styles.spacer} />
      <span className={styles.sep} />
      <Coming label="Export" title={COMING.export} icon="export" showLabel />
      <Coming label="Share" title={COMING.share} icon="share" showLabel />
      <Coming label="Play" title={COMING.play} icon="play" showLabel />
    </header>
  );
}
