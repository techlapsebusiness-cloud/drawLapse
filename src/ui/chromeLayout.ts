import { useEffect, useState } from "react";

export type WidthClass = "compact" | "medium" | "expanded" | "large" | "xl";
export type PointerKind = "coarse" | "fine";

export type ChromeLayout = {
  width: WidthClass;
  pointer: PointerKind;
  anyPointerCoarse: boolean;
  shortHeight: boolean;
  sheet: true;
  target: 36 | 44;
  showKeys: boolean;
  inlineCluster: boolean;
};

function widthClass(width: number): WidthClass {
  if (width < 600) return "compact";
  if (width < 1024) return "medium";
  if (width < 1440) return "expanded";
  if (width < 1920) return "large";
  return "xl";
}

function readLayout(): ChromeLayout {
  const width = window.innerWidth;
  const widthName = widthClass(width);
  const anyPointerCoarse = window.matchMedia("(any-pointer: coarse)").matches;
  const pointer: PointerKind = anyPointerCoarse ? "coarse" : "fine";
  const shortHeight = window.matchMedia("(max-height: 560px)").matches;
  const target: 36 | 44 = anyPointerCoarse ? 44 : 36;
  return {
    width: widthName,
    pointer,
    anyPointerCoarse,
    shortHeight,
    sheet: true,
    target,
    showKeys: widthName === "large" || widthName === "xl",
    inlineCluster: widthName === "large" || widthName === "xl",
  };
}

const SSR_LAYOUT: ChromeLayout = {
  width: "large",
  pointer: "fine",
  anyPointerCoarse: false,
  shortHeight: false,
  sheet: true,
  target: 36,
  showKeys: true,
  inlineCluster: true,
};

export function useChromeLayout(): ChromeLayout {
  const [layout, setLayout] = useState<ChromeLayout>(() =>
    typeof window === "undefined" ? SSR_LAYOUT : readLayout(),
  );

  useEffect(() => {
    const update = (): void => setLayout(readLayout());
    const coarse = window.matchMedia("(any-pointer: coarse)");
    const short = window.matchMedia("(max-height: 560px)");
    coarse.addEventListener("change", update);
    short.addEventListener("change", update);
    window.addEventListener("resize", update);
    update();
    return () => {
      coarse.removeEventListener("change", update);
      short.removeEventListener("change", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return layout;
}

export function chromeBottomPx(): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue("--chrome-bottom");
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) && n > 0 ? n : 88;
}

export function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
