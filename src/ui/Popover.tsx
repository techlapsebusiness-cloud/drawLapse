import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useUI, type PopoverName } from "./store";
import styles from "./shell.module.css";

/** Minimum distance from the popover to every edge of the canvas. */
const INSET = 6;

function trigger(name: PopoverName): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-popover-trigger="${name}"]`);
}

/**
 * Sits against the rail's right edge, level with its trigger, clamped inside the canvas.
 * No scrim: a pen-down anywhere else closes it from a capture-phase listener and the same
 * pointerdown carries on to the canvas and draws.
 */
export function Popover(props: Props) {
  const open = useUI((s) => s.popover === props.name);
  return open ? <Body {...props} /> : null;
}

type Props = { name: PopoverName; label: string; width: string; children: ReactNode };

function Body({ name, label, width, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const place = (): void => {
      const t = trigger(name)?.getBoundingClientRect();
      const c = document.querySelector("[data-canvas]")?.getBoundingClientRect();
      if (!t || !c) return;
      const left = Math.max(c.left + INSET, Math.min(t.right + INSET, c.right - INSET - el.offsetWidth));
      const top = Math.max(c.top + INSET, Math.min(t.top, c.bottom - INSET - el.offsetHeight));
      setPos((p) => (p && p.left === left && p.top === top ? p : { left, top }));
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    window.addEventListener("resize", place);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [name]);

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
    const onDown = (e: PointerEvent): void => {
      const t = e.target;
      if (t instanceof Element && (ref.current?.contains(t) || t.closest("[data-popover-trigger]"))) return;
      useUI.getState().closePopover();
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== "Escape") return;
      useUI.getState().closePopover();
      trigger(name)?.focus();
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [name]);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      data-popover={name}
      className={styles.popover}
      style={{ width, left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? "visible" : "hidden" }}
    >
      {children}
    </div>
  );
}
