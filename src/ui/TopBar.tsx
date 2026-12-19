import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { currentUser } from "../auth";
import { getScene, renameScene, subscribeDoc } from "../canvas/doc";
import { sceneIsEmpty } from "../canvas/export";
import { canRedo, canUndo, redo, subscribeHistory, undo } from "../canvas/history";
import { openCanvasId, subscribeOpenCanvas } from "../canvas/persist";
import { renameSharesForCanvas } from "../share/cloud";
import { ExportSheet } from "./ExportSheet";
import { Icon } from "./Icon";
import { ShareSheet } from "./ShareSheet";
import { SAVE_LABEL } from "./shellConfig";
import { useUI } from "./store";
import { isReadOnlyCanvas, subscribeReadOnly } from "../canvas/readOnly";
import { liveSession, startReplay, stopLive, subscribeLive } from "../canvas/live";
import { isPro, subscribePlan } from "../plan";
import styles from "./shell.module.css";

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
          <a role="menuitem" className={`${styles.btn} ${styles.menuItem}`} href="/">
            Canvases
          </a>
          <button type="button" role="menuitem" className={`${styles.btn} ${styles.menuItem}`} onClick={() => openAccount(true)}>
            <Icon name="account" />
            Account
          </button>
        </div>
      ) : null}
    </div>
  );
}

function CanvasTitle() {
  const name = useSyncExternalStore(subscribeDoc, () => getScene().name);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const skip = useRef(false);

  const commit = (): void => {
    if (skip.current) {
      skip.current = false;
      setEditing(false);
      return;
    }
    renameScene(draft);
    const user = currentUser();
    const id = openCanvasId();
    if (user && id) void renameSharesForCanvas(user.uid, id, getScene().name).catch(() => undefined);
    setEditing(false);
  };

  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      skip.current = true;
      setEditing(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editing]);

  const readOnly = useSyncExternalStore(subscribeReadOnly, isReadOnlyCanvas);
  if (!editing) {
    return (
      <button type="button" className={styles.nameBtn} disabled={readOnly} onClick={() => { if (!readOnly) { setDraft(name); setEditing(true); } }}>
        {name}
      </button>
    );
  }
  return (
    <input
      className={styles.nameInput}
      value={draft}
      maxLength={80}
      aria-label="Canvas name"
      autoFocus
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
        if (e.key === "Escape") {
          e.preventDefault();
          skip.current = true;
          e.currentTarget.blur();
        }
      }}
    />
  );
}

export function TopBar() {
  const saveState = useUI((s) => s.saveState);
  const undoable = useSyncExternalStore(subscribeHistory, canUndo);
  const redoable = useSyncExternalStore(subscribeHistory, canRedo);
  const [exportOpen, setExportOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const id = useSyncExternalStore(subscribeOpenCanvas, openCanvasId);
  const empty = useSyncExternalStore(subscribeDoc, () => sceneIsEmpty(getScene()));
  const readOnly = useSyncExternalStore(subscribeReadOnly, isReadOnlyCanvas);
  const pro = useSyncExternalStore(subscribePlan, isPro);
  const playing = useSyncExternalStore(subscribeLive, () => liveSession().kind === "replay");

  return (
    <header className={styles.top}>
      <AppMenu />
      <CanvasTitle />
      <span className={styles.saved} data-state={saveState} role="status">
        {SAVE_LABEL[saveState]}
      </span>
      {readOnly ? <span className={styles.saved}>Read only</span> : null}
      <button type="button" className={styles.btn} aria-label="Undo" title="Undo (⌘Z)" disabled={!undoable || readOnly} onClick={() => undo()}>
        <Icon name="undo" />
      </button>
      <button type="button" className={styles.btn} aria-label="Redo" title="Redo (⇧⌘Z)" disabled={!redoable || readOnly} onClick={() => redo()}>
        <Icon name="redo" />
      </button>
      <span className={styles.spacer} />
      <span className={styles.sep} />
      <button
        type="button"
        className={styles.btn}
        aria-label="Export"
        aria-disabled={empty || undefined}
        title={empty ? "Nothing to export yet" : undefined}
        onClick={() => {
          if (!empty) setExportOpen(true);
        }}
      >
        <Icon name="export" />
        <span className={styles.label}>Export</span>
      </button>
      <button
        type="button"
        className={styles.btn}
        aria-label={pro ? "Share" : "Share · Pro"}
        aria-disabled={empty || !pro || undefined}
        title={empty ? "Nothing to share yet" : !pro ? "Share · Pro" : undefined}
        onClick={() => {
          if (!empty && id && pro) setShareOpen(true);
        }}
      >
        <Icon name="share" />
        <span className={styles.label}>{pro ? "Share" : "Share · Pro"}</span>
      </button>
      <button
        type="button"
        className={styles.btn}
        aria-label={playing ? "Stop" : "Play"}
        aria-pressed={playing}
        aria-disabled={empty || undefined}
        title={empty ? "Nothing to play yet" : playing ? "Stop" : "Play the diagram"}
        onClick={() => {
          if (empty) return;
          if (playing) stopLive();
          else startReplay();
        }}
      >
        <Icon name="play" />
        <span className={styles.label}>{playing ? "Stop" : "Play"}</span>
      </button>
      {exportOpen ? <ExportSheet scene={getScene()} onClose={() => setExportOpen(false)} /> : null}
      {shareOpen && id ? <ShareSheet canvasId={id} scene={getScene()} onClose={() => setShareOpen(false)} /> : null}
    </header>
  );
}
