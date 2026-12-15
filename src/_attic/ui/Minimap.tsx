import { useEffect, useRef, useSyncExternalStore, type MouseEvent } from "react";
import { contentBounds, easeCameraTo, toWorld } from "../engine/camera";
import { getViewportSize } from "../engine/render";
import { getCameraEpoch, scene, subscribeCamera } from "../engine/scene";
import { useUI } from "./store";
import styles from "./Minimap.module.css";

const W = 168;
const H = 108;

export function Minimap() {
  const open = useUI((s) => s.minimapOpen);
  useSyncExternalStore(subscribeCamera, getCameraEpoch, getCameraEpoch);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "rgba(26, 25, 22, 0.92)";
    ctx.fillRect(0, 0, W, H);
    const [x0, y0, x1, y1] = contentBounds();
    const pad = 24;
    const bw = Math.max(1, x1 - x0 + pad * 2);
    const bh = Math.max(1, y1 - y0 + pad * 2);
    const scale = Math.min(W / bw, H / bh);
    const ox = (W - bw * scale) / 2 - (x0 - pad) * scale;
    const oy = (H - bh * scale) / 2 - (y0 - pad) * scale;
    const map = (x: number, y: number) => ({ x: x * scale + ox, y: y * scale + oy });
    ctx.fillStyle = "rgba(240, 236, 228, 0.45)";
    for (const shape of scene.shapes) {
      const [a, b, c, d] = shape.bbox;
      const p = map(a, b);
      ctx.fillRect(p.x, p.y, Math.max(1, (c - a) * scale), Math.max(1, (d - b) * scale));
    }
    ctx.strokeStyle = "rgba(240, 236, 228, 0.35)";
    ctx.lineWidth = 1;
    for (const stroke of scene.strokes) {
      const [a, b, c, d] = stroke.bbox;
      const p = map(a, b);
      ctx.strokeRect(p.x, p.y, Math.max(1, (c - a) * scale), Math.max(1, (d - b) * scale));
    }
    const view = getViewportSize();
    const a = toWorld(0, 0);
    const b = toWorld(view.width, view.height);
    const tl = map(Math.min(a.x, b.x), Math.min(a.y, b.y));
    ctx.strokeStyle = "#6965db";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(tl.x, tl.y, Math.abs(b.x - a.x) * scale, Math.abs(b.y - a.y) * scale);
  });

  if (!open) return null;

  const jump = (event: MouseEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = ((event.clientX - rect.left) / rect.width) * W;
    const my = ((event.clientY - rect.top) / rect.height) * H;
    const [x0, y0, x1, y1] = contentBounds();
    const pad = 24;
    const bw = Math.max(1, x1 - x0 + pad * 2);
    const bh = Math.max(1, y1 - y0 + pad * 2);
    const scale = Math.min(W / bw, H / bh);
    const ox = (W - bw * scale) / 2 - (x0 - pad) * scale;
    const oy = (H - bh * scale) / 2 - (y0 - pad) * scale;
    const wx = (mx - ox) / scale;
    const wy = (my - oy) / scale;
    const view = getViewportSize();
    easeCameraTo({
      x: view.width / 2 - wx * scene.camera.scale,
      y: view.height / 2 - wy * scene.camera.scale,
      scale: scene.camera.scale,
    });
  };

  return (
    <div className={styles.wrap} aria-hidden="false">
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        width={W}
        height={H}
        onClick={jump}
        aria-label="Minimap"
        role="img"
      />
    </div>
  );
}
