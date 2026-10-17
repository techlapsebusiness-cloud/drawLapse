import { useEffect, useLayoutEffect, useState } from "react";

export type PanelMode = "sheet" | "overlay" | "rail";
export type BarMode = "bleed" | "floating";
export type PointerKind = "coarse" | "fine";

export type Chrome = {
  width: number;
  height: number;
  panelMode: PanelMode;
  barMode: BarMode;
  pointer: PointerKind;
  anyPointerCoarse: boolean;
  shortHeight: boolean;
  compact: boolean;
  xl: boolean;
  target: 36 | 44;
  showKeys: boolean;
  inlineCluster: boolean;
  railWidth: number;
  creaseOffset: number;
  spanned: boolean;
  reduceMotion: boolean;
};

function pointerKind(): PointerKind {
  try {
    return window.matchMedia("(any-pointer: coarse)").matches ? "coarse" : "fine";
  } catch {
    return "fine";
  }
}

export function panelModeFor(width: number): PanelMode {
  if (width < 600) return "sheet";
  if (width < 1100) return "overlay";
  return "rail";
}

export function barModeFor(width: number, pointer: PointerKind): BarMode {
  return pointer === "coarse" || width < 1100 ? "bleed" : "floating";
}

export function chromeFrom(input: {
  width: number;
  height: number;
  pointer: PointerKind;
  shortHeight: boolean;
  reduceMotion: boolean;
  creaseOffset: number;
  spanned: boolean;
}): Chrome {
  const { width, height, pointer, shortHeight, reduceMotion, creaseOffset, spanned } = input;
  const anyPointerCoarse = pointer === "coarse";
  const panelMode = panelModeFor(width);
  const compact = width < 600;
  const xl = width >= 1920;
  const large = width >= 1440;
  return {
    width,
    height,
    panelMode,
    barMode: barModeFor(width, pointer),
    pointer,
    anyPointerCoarse,
    shortHeight,
    compact,
    xl,
    target: anyPointerCoarse ? 44 : 36,
    showKeys: large && !anyPointerCoarse,
    inlineCluster: large,
    railWidth: panelMode === "rail" ? (xl ? 280 : 216) : 0,
    creaseOffset,
    spanned,
    reduceMotion,
  };
}

function isSpanned(): boolean {
  try {
    const segs = (window as Window & { viewport?: { segments?: ReadonlyArray<DOMRect> } }).viewport?.segments;
    return Array.isArray(segs) && segs.length >= 2;
  } catch {
    return false;
  }
}

function creaseOffsetPx(width: number): number {
  try {
    const viewport = window as Window & { viewport?: { segments?: ReadonlyArray<DOMRect> } };
    const segs = viewport.viewport?.segments;
    if (segs && segs.length >= 2) {
      const left = segs[0];
      const right = segs[1];
      if (left && right) {
        const crease = left.x + left.width;
        return Math.round(crease - width / 2 - 52);
      }
    }
  } catch {
    /* ignore */
  }
  if (width >= 700 && width <= 960) return -52;
  return 0;
}

function readChrome(): Chrome {
  const width = typeof window === "undefined" ? 1440 : Math.round(window.visualViewport?.width ?? window.innerWidth);
  const height = typeof window === "undefined" ? 900 : Math.round(window.visualViewport?.height ?? window.innerHeight);
  const pointer = typeof window === "undefined" ? "fine" : pointerKind();
  const shortHeight = typeof window === "undefined" ? false : window.matchMedia("(max-height: 560px)").matches;
  const reduceMotion =
    typeof window === "undefined" ? false : window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return chromeFrom({
    width,
    height,
    pointer,
    shortHeight,
    reduceMotion,
    creaseOffset: creaseOffsetPx(width),
    spanned: isSpanned(),
  });
}

const SSR: Chrome = chromeFrom({
  width: 1440,
  height: 900,
  pointer: "fine",
  shortHeight: false,
  reduceMotion: false,
  creaseOffset: 0,
  spanned: false,
});

export function useChrome(): Chrome {
  const [chrome, setChrome] = useState<Chrome>(() => (typeof window === "undefined" ? SSR : readChrome()));

  useEffect(() => {
    const update = (): void => setChrome(readChrome());
    const coarse = window.matchMedia("(any-pointer: coarse)");
    const short = window.matchMedia("(max-height: 560px)");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    coarse.addEventListener("change", update);
    short.addEventListener("change", update);
    motion.addEventListener("change", update);
    window.addEventListener("resize", update);
    window.visualViewport?.addEventListener("resize", update);
    update();
    return () => {
      coarse.removeEventListener("change", update);
      short.removeEventListener("change", update);
      motion.removeEventListener("change", update);
      window.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("resize", update);
    };
  }, []);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    console.info("[chrome]", {
      width: chrome.width,
      height: chrome.height,
      panelMode: chrome.panelMode,
      barMode: chrome.barMode,
      pointer: chrome.pointer,
      target: chrome.target,
    });
  }, [chrome.width, chrome.height, chrome.panelMode, chrome.barMode, chrome.pointer, chrome.target]);

  useLayoutEffect(() => {
    document.documentElement.style.setProperty("--rail-width", `${chrome.railWidth}px`);
    document.documentElement.style.setProperty("--chrome-target", `${chrome.target}px`);
    document.documentElement.style.setProperty("--chrome-bottom-motion", chrome.reduceMotion ? "0ms" : "150ms");
    document.documentElement.dataset.panel = chrome.panelMode;
    document.documentElement.dataset.bar = chrome.barMode;
    document.documentElement.dataset.pointer = chrome.pointer;
  }, [chrome]);

  return chrome;
}

let chromeBottomEpoch = 0;
const chromeBottomListeners = new Set<() => void>();

export function subscribeChromeBottom(onStoreChange: () => void): () => void {
  chromeBottomListeners.add(onStoreChange);
  return () => chromeBottomListeners.delete(onStoreChange);
}

export function getChromeBottomEpoch(): number {
  return chromeBottomEpoch;
}

export function safeAreaInsetBottom(): number {
  if (typeof document === "undefined") return 0;
  const probe = document.createElement("div");
  probe.style.cssText =
    "position:absolute;visibility:hidden;pointer-events:none;padding-bottom:env(safe-area-inset-bottom,0px)";
  document.documentElement.appendChild(probe);
  const value = Number.parseFloat(getComputedStyle(probe).paddingBottom) || 0;
  probe.remove();
  return value;
}

export function applyChromeBottom(parts: {
  bar: number;
  hint: number;
  peek: number;
  safe?: number;
  reduceMotion: boolean;
}): void {
  const safe = parts.safe ?? 0;
  const value = Math.max(72, Math.round(parts.bar + parts.hint + parts.peek + safe + 12));
  const next = `${value}px`;
  const motion = parts.reduceMotion ? "0ms" : "150ms";
  const root = document.documentElement.style;
  const changed = root.getPropertyValue("--chrome-bottom") !== next;
  root.setProperty("--chrome-bottom", next);
  root.setProperty("--chrome-bottom-motion", motion);
  if (!changed) return;
  chromeBottomEpoch += 1;
  for (const listener of chromeBottomListeners) listener();
}

export function chromeBottomPx(): number {
  if (typeof document === "undefined") return 88;
  const raw = getComputedStyle(document.documentElement).getPropertyValue("--chrome-bottom");
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) && n > 0 ? n : 88;
}

export function reducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
