import { useEffect, useRef, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { Chrome } from "../chrome/useChrome";
import { useUI } from "../store";
import { MenuRows } from "./MenuRows";
import { MORE_MENU, sectionColumns, visibleRows, type MenuRow } from "./moreMenu";
import { toggleRadialPref, useMenuContext } from "./useMenuContext";
import styles from "./menu.module.css";

const BAR_W = 318;
const COL_W = 720;
const GAP = 8;
const MARGIN = 12;

export function MorePopover({
  chrome,
  origin = "bar",
  anchor,
}: {
  chrome: Chrome;
  origin?: "bar" | "radial";
  anchor?: { x: number; y: number };
}) {
  const ctx = useMenuContext(chrome);
  const setMoreOpen = useUI((s) => s.setMoreOpen);
  const ref = useRef<HTMLDivElement>(null);
  const sections = sectionColumns(visibleRows(MORE_MENU, ctx));
  const vw = chrome.width;
  const vh = chrome.height;
  const trigger = origin === "bar" ? document.querySelector("[data-more-trigger]")?.getBoundingClientRect() : undefined;
  const maxH =
    origin === "bar" && trigger ? Math.max(160, trigger.top - MARGIN) : Math.min(vh * 0.72, 560);
  const packed = packLayout(sections.length, vw, maxH, origin);
  const style =
    origin === "radial" && anchor
      ? placeRadial(anchor, vw, vh, packed.w, maxH)
      : placeBar(vw, vh, packed.w, maxH, trigger);
  const groups = packSections(sections, packed.cols);

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("[role='menuitem'], [role='switch']")?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onPointer = (event: PointerEvent): void => {
      if (!(event.target instanceof Node)) return;
      if (ref.current?.contains(event.target)) return;
      if (event.target instanceof Element && event.target.closest("[data-radial-host], [data-more-trigger]")) return;
      setMoreOpen(false);
    };
    window.addEventListener("pointerdown", onPointer);
    return () => window.removeEventListener("pointerdown", onPointer);
  }, [setMoreOpen]);

  const node = (
    <div
      ref={ref}
      className={styles.popover}
      role="menu"
      aria-label="File and canvas"
      data-cols={String(packed.cols)}
      style={style}
    >
      <div className={styles.cols} data-cols={String(packed.cols)}>
        {packed.cols === 1 ? (
          <MenuRows ctx={ctx} onToggleRadial={toggleRadialPref} onActivate={() => setMoreOpen(false)} />
        ) : (
          groups.map((group, i) => (
            <div key={i}>
              {group.map((col) => (
                <div key={col.label}>
                  <p className={styles.section}>{col.label}</p>
                  <MenuRows
                    ctx={ctx}
                    items={col.rows}
                    onToggleRadial={toggleRadialPref}
                    onActivate={() => setMoreOpen(false)}
                  />
                </div>
              ))}
            </div>
          ))
        )}
      </div>
    </div>
  );

  return createPortal(node, document.body);
}

const ROW = 46;
const SECTION = 28;
const SINGLE_H = 10 * ROW + 3 * SECTION + 24;

type SectionCol = { label: string; rows: MenuRow[] };

function packLayout(
  sectionCount: number,
  vw: number,
  maxH: number,
  origin: "bar" | "radial",
): { cols: number; w: number } {
  const room = vw - MARGIN * 2;
  if (SINGLE_H <= maxH || room < BAR_W * 2 - 40) return { cols: 1, w: Math.min(BAR_W, room) };
  if (sectionCount >= 3 && origin === "radial" && room >= COL_W && maxH >= 220) {
    return { cols: 3, w: Math.min(COL_W, room) };
  }
  return { cols: 2, w: Math.min(BAR_W * 2, room) };
}

function packSections(sections: SectionCol[], cols: number): SectionCol[][] {
  if (cols <= 1) return [sections];
  if (cols >= 3) return sections.map((s) => [s]);
  const [first, ...rest] = sections;
  return first ? [[first], rest] : [sections];
}

function clampLeft(left: number, w: number, vw: number): number {
  return Math.min(Math.max(MARGIN, left), Math.max(MARGIN, vw - w - MARGIN));
}

function placeBar(
  vw: number,
  vh: number,
  w: number,
  maxH: number,
  trigger?: DOMRect,
): CSSProperties {
  let left = trigger ? trigger.right - w : vw - w - MARGIN;
  left = clampLeft(left, w, vw);
  const bottom = trigger ? Math.max(MARGIN, vh - trigger.top + GAP) : 72;
  return {
    position: "fixed",
    left,
    right: "auto",
    top: "auto",
    bottom,
    width: w,
    maxHeight: maxH,
    transform: "none",
  };
}

function placeRadial(
  anchor: { x: number; y: number },
  vw: number,
  vh: number,
  w: number,
  maxH: number,
): CSSProperties {
  let left = anchor.x + 40;
  if (left + w > vw - MARGIN) left = anchor.x - w - 40;
  left = clampLeft(left, w, vw);
  let top = anchor.y - Math.min(maxH, SINGLE_H) / 2;
  top = Math.min(Math.max(MARGIN, top), Math.max(MARGIN, vh - maxH - MARGIN));
  return {
    position: "fixed",
    left,
    top,
    right: "auto",
    bottom: "auto",
    width: w,
    maxHeight: maxH,
    transform: "none",
  };
}
