import { connectorPath } from "./connectors";
import { markCameraChanged, markPaperDirty, scene } from "./scene";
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

/** Convert a CSS-pixel length to world units at the current (or given) zoom. */
export function worldFromScreen(px: number, scale = scene.camera.scale): number {
  return px / Math.max(scale, 0.05);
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
  if (camera === scene.camera) markCameraChanged();
}

export function panBy(dx: number, dy: number, camera: Camera = scene.camera): void {
  camera.x += dx;
  camera.y += dy;
  if (camera === scene.camera) markCameraChanged();
}

export function contentBounds(): [number, number, number, number] {
  if (scene.strokes.length === 0 && scene.shapes.length === 0) {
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
  const grow = (bbox: [number, number, number, number]): void => {
    const [x0, y0, x1, y1] = bbox;
    if (x0 < minX) minX = x0;
    if (y0 < minY) minY = y0;
    if (x1 > maxX) maxX = x1;
    if (y1 > maxY) maxY = y1;
  };
  for (const stroke of scene.strokes) grow(stroke.bbox);
  for (const shape of scene.shapes) grow(shape.bbox);
  for (const connector of scene.connectors) {
    const pts = connectorPath(connector);
    if (!pts || pts.length === 0) continue;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    grow([minX, minY, maxX, maxY]);
  }
  if (!Number.isFinite(minX)) {
    return [
      TEST_RECT.x,
      TEST_RECT.y,
      TEST_RECT.x + TEST_RECT.w,
      TEST_RECT.y + TEST_RECT.h,
    ];
  }
  return [minX, minY, maxX, maxY];
}

/** Tight drawing AABB, or a tiny box when the canvas is empty. */
export function drawingBounds(): [number, number, number, number] {
  if (scene.strokes.length === 0 && scene.shapes.length === 0) {
    return [0, 0, 1, 1];
  }
  return contentBounds();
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
  markCameraChanged();
}

export function cameraForBox(
  box: readonly [number, number, number, number],
  viewWidth: number,
  viewHeight: number,
  padding = 72,
): Camera {
  const w = Math.max(1, box[2] - box[0]);
  const h = Math.max(1, box[3] - box[1]);
  const scale = clampZoom(Math.min((viewWidth - padding * 2) / w, (viewHeight - padding * 2) / h));
  const cx = (box[0] + box[2]) / 2;
  const cy = (box[1] + box[3]) / 2;
  return {
    scale,
    x: viewWidth / 2 - cx * scale,
    y: viewHeight / 2 - cy * scale,
  };
}

let cameraAnim: number | null = null;

/** Ease the live camera toward `target` over `ms`. Instant if the user prefers reduced motion. */
export function easeCameraTo(target: Camera, ms = 280): void {
  if (cameraAnim !== null) cancelAnimationFrame(cameraAnim);
  const reduced =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced || ms <= 0) {
    scene.camera.x = target.x;
    scene.camera.y = target.y;
    scene.camera.scale = clampZoom(target.scale);
    markCameraChanged();
    return;
  }
  const from = { x: scene.camera.x, y: scene.camera.y, scale: scene.camera.scale };
  const start = performance.now();
  const tick = (now: number): void => {
    const t = Math.min(1, (now - start) / ms);
    const u = 1 - (1 - t) ** 3;
    scene.camera.x = from.x + (target.x - from.x) * u;
    scene.camera.y = from.y + (target.y - from.y) * u;
    scene.camera.scale = from.scale + (clampZoom(target.scale) - from.scale) * u;
    markCameraChanged();
    markPaperDirty();
    if (t < 1) cameraAnim = requestAnimationFrame(tick);
    else cameraAnim = null;
  };
  cameraAnim = requestAnimationFrame(tick);
}

/** World AABB currently on screen, padded in CSS pixels. */
export function viewWorldAabb(
  viewWidth: number,
  viewHeight: number,
  camera: Camera = scene.camera,
  padPx = 72,
): [number, number, number, number] {
  const pad = padPx / Math.max(camera.scale, 0.05);
  const x0 = (0 - camera.x) / camera.scale;
  const y0 = (0 - camera.y) / camera.scale;
  const x1 = (viewWidth - camera.x) / camera.scale;
  const y1 = (viewHeight - camera.y) / camera.scale;
  return [
    Math.min(x0, x1) - pad,
    Math.min(y0, y1) - pad,
    Math.max(x0, x1) + pad,
    Math.max(y0, y1) + pad,
  ];
}

export function bboxIntersectsView(
  bbox: readonly [number, number, number, number],
  view: readonly [number, number, number, number],
): boolean {
  return bbox[2] >= view[0] && bbox[0] <= view[2] && bbox[3] >= view[1] && bbox[1] <= view[3];
}
