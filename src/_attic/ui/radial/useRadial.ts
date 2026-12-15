import { useCallback, useEffect, useRef, useState } from "react";
import type { Chrome } from "../chrome/useChrome";
import { useUI } from "../store";
import { clampPuckFraction, type Insets, type Point, type Size } from "./geometry";
import { canUseRadial, radialIsActive } from "./policy";

export { canUseRadial, radialIsActive };

const POS_KEY = "ic-radial-pos";
const DEFAULT: Point = { x: 0.72, y: 0.76 };

type PosPack = { portrait: Point; landscape: Point };

function isLandscape(size: Size): boolean {
  return size.w > size.h;
}

function readPos(): PosPack {
  try {
    const raw = localStorage.getItem(POS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PosPack;
      if (parsed?.portrait && parsed?.landscape) return parsed;
    }
  } catch {
    /* ignore */
  }
  return { portrait: { ...DEFAULT }, landscape: { ...DEFAULT } };
}

function writePos(pack: PosPack): void {
  try {
    localStorage.setItem(POS_KEY, JSON.stringify(pack));
  } catch {
    /* ignore */
  }
}

export function readSafeInsets(): Insets {
  if (typeof document === "undefined") return { top: 0, right: 0, bottom: 0, left: 0 };
  const probe = document.createElement("div");
  probe.style.cssText =
    "position:absolute;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)";
  document.documentElement.appendChild(probe);
  const cs = getComputedStyle(probe);
  const insets = {
    top: Number.parseFloat(cs.paddingTop) || 0,
    right: Number.parseFloat(cs.paddingRight) || 0,
    bottom: Number.parseFloat(cs.paddingBottom) || 0,
    left: Number.parseFloat(cs.paddingLeft) || 0,
  };
  probe.remove();
  return insets;
}

export function viewportSize(): Size {
  return {
    w: Math.round(window.visualViewport?.width ?? window.innerWidth),
    h: Math.round(window.visualViewport?.height ?? window.innerHeight),
  };
}

export function clampPixel(x: number, y: number): Point {
  const size = viewportSize();
  const frac = clampPuckFraction({ x: x / size.w, y: y / size.h }, size, readSafeInsets());
  return { x: frac.x * size.w, y: frac.y * size.h };
}

export function useRadial(chrome: Chrome) {
  const pref = useUI((s) => s.radialPref);
  const active = radialIsActive(pref, chrome);
  const packRef = useRef(readPos());
  const [frac, setFrac] = useState<Point>(() => {
    const size = typeof window === "undefined" ? { w: 800, h: 800 } : viewportSize();
    const pack = packRef.current;
    return isLandscape(size) ? pack.landscape : pack.portrait;
  });
  const posRef = useRef(frac);
  posRef.current = frac;

  const persist = useCallback((next: Point, size: Size) => {
    const insets = readSafeInsets();
    const clamped = clampPuckFraction(next, size, insets);
    const pack = packRef.current;
    if (isLandscape(size)) pack.landscape = clamped;
    else pack.portrait = clamped;
    packRef.current = pack;
    writePos(pack);
    posRef.current = clamped;
    setFrac(clamped);
  }, []);

  useEffect(() => {
    if (!active) return;
    const size = viewportSize();
    persist(posRef.current, size);
    const onResize = (): void => {
      persist(posRef.current, viewportSize());
    };
    window.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, [active, persist]);

  const setPixel = useCallback(
    (x: number, y: number) => {
      const size = viewportSize();
      persist({ x: x / size.w, y: y / size.h }, size);
    },
    [persist],
  );

  return { active, frac, setPixel, can: canUseRadial(chrome) };
}

export { PUCK_SIZE } from "./geometry";
