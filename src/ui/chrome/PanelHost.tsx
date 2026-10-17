import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useUI, type SheetSnap } from "../store";
import { OptionsPanel } from "./OptionsPanel";
import type { Chrome } from "./useChrome";
import styles from "./chrome.module.css";

const SNAPS: SheetSnap[] = ["peek", "half", "full"];
const PEEK_H = 96;
const CLICK_SLOP = 12;
const RUBBER = 0.28;
const ELASTIC = "height 520ms cubic-bezier(0.22, 1.42, 0.28, 1)";

function viewH(): number {
  return Math.round(window.visualViewport?.height ?? window.innerHeight);
}

function snapPx(snap: SheetSnap, short: boolean, vh = viewH()): number {
  if (snap === "peek") return PEEK_H;
  if (snap === "half" || short) return Math.round(vh * 0.45);
  return Math.round(vh * 0.88);
}

function allowedSnaps(short: boolean): SheetSnap[] {
  return short ? ["peek", "half"] : SNAPS;
}

function rubber(h: number, min: number, max: number): number {
  if (h < min) return min + (h - min) * RUBBER;
  if (h > max) return max + (h - max) * RUBBER;
  return h;
}

function pickSnap(h: number, heightVel: number, short: boolean): SheetSnap {
  const vh = viewH();
  const snaps = allowedSnaps(short).map((snap) => ({ snap, px: snapPx(snap, short, vh) }));
  const projected = h + heightVel * 180;
  if (heightVel > 0.55) {
    const higher = snaps.find((s) => s.px > h + 8);
    if (higher) return higher.snap;
  }
  if (heightVel < -0.55) {
    const lower = [...snaps].reverse().find((s) => s.px < h - 8);
    if (lower) return lower.snap;
  }
  let best = snaps[0]!;
  let dist = Infinity;
  for (const s of snaps) {
    const d = Math.abs(s.px - projected);
    if (d < dist) {
      dist = d;
      best = s;
    }
  }
  return best.snap;
}

function nextOpenSnap(snap: SheetSnap, short: boolean): SheetSnap {
  if (snap === "peek") return "half";
  if (snap === "half" && !short) return "full";
  return "peek";
}

type Drag = {
  y: number;
  h: number;
  lastY: number;
  lastT: number;
  vel: number;
  moved: boolean;
};

export function PanelHost({ chrome }: { chrome: Chrome }) {
  const panelOpen = useUI((s) => s.panelOpen);
  const sheetSnap = useUI((s) => s.sheetSnap);
  const togglePanel = useUI((s) => s.togglePanel);
  const closePanel = useUI((s) => s.closePanel);
  const setSheetSnap = useUI((s) => s.setSheetSnap);
  const bodyRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const hRef = useRef(PEEK_H);
  const ignoreClick = useRef(false);
  const [sheetH, setSheetH] = useState(() => snapPx(sheetSnap, chrome.shortHeight));
  const [isDragging, setIsDragging] = useState(false);
  const snap = chrome.shortHeight && sheetSnap === "full" ? "half" : sheetSnap;
  const minH = PEEK_H;
  const maxH = snapPx(chrome.shortHeight ? "half" : "full", chrome.shortHeight);
  hRef.current = sheetH;

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      if (chrome.panelMode === "overlay" && panelOpen) closePanel();
      if (chrome.panelMode === "sheet" && sheetSnap !== "peek") setSheetSnap("peek");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [chrome.panelMode, panelOpen, sheetSnap, closePanel, setSheetSnap]);

  useEffect(() => {
    const move = (event: globalThis.PointerEvent): void => {
      const start = drag.current;
      if (!start) return;
      const dt = Math.max(1, event.timeStamp - start.lastT);
      start.vel = (event.clientY - start.lastY) / dt;
      start.lastY = event.clientY;
      start.lastT = event.timeStamp;
      const dy = start.y - event.clientY;
      if (Math.abs(dy) > CLICK_SLOP) start.moved = true;
      const lo = PEEK_H;
      const hi = snapPx(chrome.shortHeight ? "half" : "full", chrome.shortHeight);
      setSheetH(rubber(start.h + dy, lo, hi));
    };
    const up = (): void => {
      const start = drag.current;
      if (!start) return;
      drag.current = null;
      setIsDragging(false);
      if (!start.moved) return;
      ignoreClick.current = true;
      const next = pickSnap(hRef.current, -start.vel, chrome.shortHeight);
      setSheetH(snapPx(next, chrome.shortHeight));
      setSheetSnap(next);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [chrome.shortHeight, setSheetSnap]);

  useEffect(() => {
    if (chrome.panelMode !== "sheet") return;
    if (drag.current) return;
    setSheetH(snapPx(snap, chrome.shortHeight));
  }, [chrome.panelMode, snap, chrome.shortHeight, chrome.height]);

  const panel = <OptionsPanel chrome={chrome} compactSelect={chrome.panelMode === "sheet"} />;

  if (chrome.panelMode === "rail") {
    return (
      <aside className={`${styles.host} ${styles.rail}`} aria-label="Tool options">
        <div className={styles.body} ref={bodyRef}>
          {panel}
        </div>
      </aside>
    );
  }

  if (chrome.panelMode === "overlay") {
    return (
      <aside
        className={`${styles.host} ${styles.overlay}`}
        data-open={panelOpen ? "true" : "false"}
        aria-label="Tool options"
      >
        <button
          type="button"
          className={styles.tab}
          aria-label={panelOpen ? "Hide options" : "Open options"}
          aria-expanded={panelOpen}
          onClick={() => togglePanel()}
        >
          <svg viewBox="0 0 14 14" aria-hidden="true">
            <path
              d="M8.6 2.4 4.2 7l4.4 4.6"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <div className={styles.body} ref={bodyRef} aria-hidden={panelOpen ? undefined : true}>
          {panel}
        </div>
      </aside>
    );
  }

  const modal = snap === "full";

  const cycleSnap = (dir: 1 | -1): void => {
    const allowed = allowedSnaps(chrome.shortHeight);
    const i = allowed.indexOf(snap);
    const next = allowed[i + dir] ?? allowed[dir > 0 ? allowed.length - 1 : 0];
    if (next) setSheetSnap(next);
  };

  const onHandleKey = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (event.key === "ArrowUp") {
      event.preventDefault();
      cycleSnap(1);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      cycleSnap(-1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setSheetSnap(nextOpenSnap(snap, chrome.shortHeight));
    }
  };

  const onHandleDown = (event: PointerEvent<HTMLButtonElement>): void => {
    if (event.button !== 0) return;
    drag.current = {
      y: event.clientY,
      h: hRef.current,
      lastY: event.clientY,
      lastT: event.timeStamp,
      vel: 0,
      moved: false,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
    setIsDragging(true);
  };

  const onHandleMove = (event: PointerEvent<HTMLButtonElement>): void => {
    const start = drag.current;
    if (!start) return;
    const dt = Math.max(1, event.timeStamp - start.lastT);
    start.vel = (event.clientY - start.lastY) / dt;
    start.lastY = event.clientY;
    start.lastT = event.timeStamp;
    const dy = start.y - event.clientY;
    if (Math.abs(dy) > CLICK_SLOP) start.moved = true;
    setSheetH(rubber(start.h + dy, minH, maxH));
  };

  const finishDrag = (event: PointerEvent<HTMLButtonElement>): void => {
    const start = drag.current;
    drag.current = null;
    if (!start) return;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      /* ignore */
    }
    setIsDragging(false);
    if (!start.moved) return;
    ignoreClick.current = true;
    const next = pickSnap(hRef.current, -start.vel, chrome.shortHeight);
    setSheetH(snapPx(next, chrome.shortHeight));
    setSheetSnap(next);
  };

  const onHandleClick = (): void => {
    if (ignoreClick.current) {
      ignoreClick.current = false;
      return;
    }
    const next = nextOpenSnap(snap, chrome.shortHeight);
    setSheetH(snapPx(next, chrome.shortHeight));
    setSheetSnap(next);
  };

  return (
    <div
      className={`${styles.host} ${styles.sheet}`}
      data-chrome-sheet=""
      data-dragging={isDragging ? "true" : "false"}
      style={{
        height: sheetH,
        transition: chrome.reduceMotion || isDragging ? "none" : ELASTIC,
      }}
      role="dialog"
      aria-modal={modal ? "true" : "false"}
      aria-label="Tool options"
    >
      <button
        type="button"
        className={styles.handle}
        aria-label={snap === "peek" ? "Open options" : "Resize panel"}
        aria-expanded={snap !== "peek"}
        onKeyDown={onHandleKey}
        onPointerDown={onHandleDown}
        onPointerMove={onHandleMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onClick={onHandleClick}
      >
        <span />
      </button>
      <div className={styles.body} ref={bodyRef}>
        {panel}
      </div>
    </div>
  );
}

export function scrollPanelToInk(): void {
  document.getElementById("ink-start")?.scrollIntoView({ block: "start" });
}
