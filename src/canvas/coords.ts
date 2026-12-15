/**
 * Three coordinate spaces, never mixed:
 * - screen: CSS px from the canvas element's top-left. Pointer events only.
 * - device: physical px (screen × dpr). Inside the render call only.
 * - world:  scene units, zoom-independent. Everything stored.
 * The brands make a screen point unassignable to a world point and back.
 */
declare const screenBrand: unique symbol;
declare const worldBrand: unique symbol;

export type ScreenPt = { readonly x: number; readonly y: number; readonly [screenBrand]: true };
export type WorldPt = { readonly x: number; readonly y: number; readonly [worldBrand]: true };

/** `x`/`y` is the world point under the screen's top-left corner. */
export type Viewport = { x: number; y: number; zoom: number };

export const ZOOM_MIN = 0.1;
export const ZOOM_MAX = 8;

export const screenPt = (x: number, y: number): ScreenPt => ({ x, y }) as ScreenPt;
export const worldPt = (x: number, y: number): WorldPt => ({ x, y }) as WorldPt;

export const toWorld = (p: ScreenPt, v: Viewport): WorldPt => worldPt(p.x / v.zoom + v.x, p.y / v.zoom + v.y);

export const toScreen = (p: WorldPt, v: Viewport): ScreenPt => screenPt((p.x - v.x) * v.zoom, (p.y - v.y) * v.zoom);

export const clampZoom = (zoom: number): number => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));

/** Zooms to `zoom` keeping the world point under `anchor` fixed on screen. */
export function zoomAt(v: Viewport, anchor: ScreenPt, zoom: number): Viewport {
  const next = clampZoom(zoom);
  const pinned = toWorld(anchor, v);
  return { x: pinned.x - anchor.x / next, y: pinned.y - anchor.y / next, zoom: next };
}

/** Pans by a screen-space delta. */
export function panBy(v: Viewport, dx: number, dy: number): Viewport {
  return { x: v.x - dx / v.zoom, y: v.y - dy / v.zoom, zoom: v.zoom };
}
