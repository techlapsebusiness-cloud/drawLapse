export type Point = {
  x: number;
  y: number;
  /** Pressure in 0..1. */
  p: number;
};

export type Stroke = {
  id: string;
  color: string;
  /** Base nib width in world units. */
  size: number;
  /** World coordinates, never screen. */
  points: Point[];
  /** Cached [minX, minY, maxX, maxY], recomputed on commit. */
  bbox: [number, number, number, number];
};

/** World → screen: `screen = world * scale + offset`. */
export type Camera = {
  x: number;
  y: number;
  scale: number;
};

export type Tool = "pen" | "eraser" | "hand";

export const ZOOM_MIN = 0.05;
export const ZOOM_MAX = 24;
export const GRID_HIDE_ZOOM = 0.4;
export const DPR_MAX = 3;

/** Static world-space fixture used to verify the camera in milestone 1. */
export const TEST_RECT = {
  x: -140,
  y: -90,
  w: 280,
  h: 180,
} as const;
