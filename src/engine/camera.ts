import { scene } from "./scene";
import { TEST_RECT, ZOOM_MAX, ZOOM_MIN, type Camera } from "./types";

export function clampZoom(scale: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, scale));
}

export function toScreen(
  wx: number,
  wy: number,
  camera: Camera = scene.camera,
): { x: number; y: number } {
  return {
    x: wx * camera.scale + camera.x,
    y: wy * camera.scale + camera.y,
  };
}

export function toWorld(
  sx: number,
  sy: number,
  camera: Camera = scene.camera,
): { x: number; y: number } {
  return {
    x: (sx - camera.x) / camera.scale,
    y: (sy - camera.y) / camera.scale,
  };
}

/** Change scale so the world point currently under (sx, sy) stays there. */
export function zoomAt(
  sx: number,
  sy: number,
  nextScale: number,
  camera: Camera = scene.camera,
): void {
  const world = toWorld(sx, sy, camera);
  camera.scale = clampZoom(nextScale);
  camera.x = sx - world.x * camera.scale;
  camera.y = sy - world.y * camera.scale;
}

export function panBy(dx: number, dy: number, camera: Camera = scene.camera): void {
  camera.x += dx;
  camera.y += dy;
}

export function contentBounds(): [number, number, number, number] {
  if (scene.strokes.length === 0) {
    return [
      TEST_RECT.x,
      TEST_RECT.y,
      TEST_RECT.x + TEST_RECT.w,
      TEST_RECT.y + TEST_RECT.h,
    ];
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const stroke of scene.strokes) {
    const [x0, y0, x1, y1] = stroke.bbox;
    if (x0 < minX) minX = x0;
    if (y0 < minY) minY = y0;
    if (x1 > maxX) maxX = x1;
    if (y1 > maxY) maxY = y1;
  }
  return [minX, minY, maxX, maxY];
}

export function fitToContent(
  viewWidth: number,
  viewHeight: number,
  padding = 72,
): void {
  const [minX, minY, maxX, maxY] = contentBounds();
  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);
  const scale = clampZoom(
    Math.min((viewWidth - padding * 2) / w, (viewHeight - padding * 2) / h),
  );
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  scene.camera.scale = scale;
  scene.camera.x = viewWidth / 2 - cx * scale;
  scene.camera.y = viewHeight / 2 - cy * scale;
}
