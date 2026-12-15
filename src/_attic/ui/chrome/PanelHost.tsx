import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useUI, type SheetSnap } from "../store";
import { inertProps } from "../inert";
import { useFocusTrap } from "../useFocusTrap";
import { OptionsPanel } from "./OptionsPanel";
import { selectionInSheet, type Chrome } from "./useChrome";
import styles from "./chrome.module.css";

const SNAPS: SheetSnap[] = ["hidden", "peek", "half", "full"];
export const PEEK_H = 88;
const CLICK_SLOP = 12;
/** Damped snap: RESPONSIVE.md motion vocabulary, never elastic. */
export const SHEET_SNAP_TRANSITION = "height 180ms ease-out";

function viewH(): number {
  return Math.round(window.visualViewport?.height ?? window.innerHeight);
}

/** Hidden keeps only the drag handle, one hit target tall, so the sheet can be pulled back. */
export function snapPx(snap: SheetSnap, short: boolean, vh: number, handle: number): number {
  if (snap === "hidden") return handle;
  if (snap === "peek") return PEEK_H;
  if (snap === "half" || short) return Math.round(vh * 0.45);
  return Math.round(vh * 0.88);
}

export function allowedSnaps(short: boolean): SheetSnap[] {
  return short ? ["hidden", "peek", "half"] : SNAPS;
}

export function clampSheet(h: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, h));
}

/** `heightVel` is px/ms, positive when the sheet grows. */
export function pickSnap(h: number, heightVel: number, short: boolean, vh: number, handle: number): SheetSnap {
  const snaps = allowedSnaps(short).map((snap) => ({ snap, px: snapPx(snap, short, vh, handle) }));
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
  if (snap === "hidden") return "peek";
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
  const sheetSnap = useUI((s) => s.sheetSnap);
  const setSheetSnap = useUI((s) => s.setSheetSnap);
  const sheetRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const hRef = useRef(PEEK_H);
  const ignoreClick = useRef(false);
  const handleH = chrome.target;
  const px = (snap: SheetSnap): number => snapPx(snap, chrome.shortHeight, viewH(), handleH);
  const [sheetH, setSheetH] = useState(() => px(sheetSnap));
  const [isDragging, setIsDragging] = useState(false);
  const snap = chrome.shortHeight && sheetSnap === "full" ? "half" : sheetSnap;
  const minH = px("hidden");
  const maxH = px(chrome.shortHeight ? "half" : "full");
  hRef.current = sheetH;

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      if (sheetSnap === "half" || sheetSnap === "full") setSheetSnap("peek");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetSnap, setSheetSnap]);

  const settle = (start: Drag): void => {
    ignoreClick.current = true;
    const next = pickSnap(hRef.current, -start.vel, chrome.shortHeight, viewH(), handleH);
    setSheetH(px(next));
    setSheetSnap(next);
  };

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
      setSheetH(clampSheet(start.h + dy, minH, maxH));
    };
    const up = (): void => {
      const start = drag.current;
      if (!start) return;
      drag.current = null;
      setIsDragging(false);
      if (start.moved) settle(start);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [minH, maxH, chrome.shortHeight, handleH, setSheetSnap]);

  useEffect(() => {
    if (drag.current) return;
    setSheetH(snapPx(snap, chrome.shortHeight, viewH(), handleH));
  }, [snap, chrome.shortHeight, chrome.height, handleH]);

  const panel = <OptionsPanel chrome={chrome} compactSelect={selectionInSheet(chrome.sizeClass)} />;
  const modal = snap === "full";
  const hidden = snap === "hidden";
  useFocusTrap(sheetRef, modal);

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
    if (start.moved) settle(start);
  };

  const onHandleClick = (): void => {
    if (ignoreClick.current) {
      ignoreClick.current = false;
      return;
    }
    const next = nextOpenSnap(snap, chrome.shortHeight);
    setSheetH(px(next));
    setSheetSnap(next);
  };

  return (
    <div
      ref={sheetRef}
      className={`${styles.host} ${styles.sheet}`}
      data-chrome-sheet=""
      data-snap={snap}
      data-dragging={isDragging ? "true" : "false"}
      style={{
        height: sheetH,
        transition: chrome.reduceMotion || isDragging ? "none" : SHEET_SNAP_TRANSITION,
      }}
      role="dialog"
      aria-modal={modal ? "true" : "false"}
      aria-label="Tool options"
    >
      <button
        type="button"
        className={styles.handle}
        aria-label={hidden ? "Show options" : snap === "peek" ? "Open options" : "Resize panel"}
        aria-expanded={snap === "half" || snap === "full"}
        onKeyDown={onHandleKey}
        onPointerDown={onHandleDown}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onClick={onHandleClick}
      >
        <span />
      </button>
      <div className={styles.body} ref={bodyRef} {...inertProps(hidden)}>
        {panel}
      </div>
    </div>
  );
}

export function scrollPanelToInk(): void {
  document.getElementById("ink-start")?.scrollIntoView({ block: "start" });
}
