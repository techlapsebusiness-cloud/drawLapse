import { worldFromScreen } from "./camera";
import { scene } from "./scene";
import { ARCH_STAMP_H, ARCH_STAMP_W } from "./snap";
import type { ShapeKind, StampStyle } from "./types";

export const TAP_SCREEN_PX = 40;
export const ARROW_MIN_SCREEN_PX = 24;

const PLACE_PX = {
  text: { w: 240, h: 80 },
  sketchStamp: { w: 112, h: 112 },
  note: { w: 200, h: 136 },
  frame: { w: 280, h: 200 },
  geometric: { w: 160, h: 120 },
  image: 280,
} as const;

function coarseBump(): number {
  try {
    return window.matchMedia("(any-pointer: coarse)").matches ? 1.2 : 1;
  } catch {
    return 1;
  }
}

function screenBox(w: number, h: number): { w: number; h: number } {
  const bump = coarseBump();
  return {
    w: worldFromScreen(w * bump),
    h: worldFromScreen(h * bump),
  };
}

export function isTapExtent(w: number, h: number): boolean {
  const scale = Math.max(scene.camera.scale, 0.05);
  return w * scale < TAP_SCREEN_PX && h * scale < TAP_SCREEN_PX;
}

export function arrowMinWorld(): number {
  return worldFromScreen(ARROW_MIN_SCREEN_PX);
}

export function placeBoxFor(
  kind: ShapeKind,
  extras?: { stampStyle?: StampStyle; equal?: boolean },
): { w: number; h: number } {
  if (kind === "text") return screenBox(PLACE_PX.text.w, PLACE_PX.text.h);
  if (kind === "note") return screenBox(PLACE_PX.note.w, PLACE_PX.note.h);
  if (kind === "frame") return screenBox(PLACE_PX.frame.w, PLACE_PX.frame.h);
  if (kind === "stamp") {
    if (extras?.stampStyle === "arch") return { w: ARCH_STAMP_W, h: ARCH_STAMP_H };
    return screenBox(PLACE_PX.sketchStamp.w, PLACE_PX.sketchStamp.h);
  }
  const geo = screenBox(PLACE_PX.geometric.w, PLACE_PX.geometric.h);
  if (extras?.equal) return { w: geo.w, h: geo.w };
  return geo;
}

export function imagePlaceSize(naturalW: number, naturalH: number): { w: number; h: number } {
  const bump = coarseBump();
  const long = worldFromScreen(PLACE_PX.image * bump);
  const aspect = naturalH > 0 ? naturalW / Math.max(1, naturalH) : 4 / 3;
  if (aspect >= 1) return { w: long, h: long / aspect };
  return { w: long * aspect, h: long };
}
