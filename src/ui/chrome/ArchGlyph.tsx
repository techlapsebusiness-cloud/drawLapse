import { memo, useEffect, useRef } from "react";
import { drawArchIcon } from "../../engine/archIcons";
import type { StampKind } from "../../engine/types";
import styles from "./chrome.module.css";

export const ArchGlyph = memo(function ArchGlyph({
  kind,
  color,
  size = 36,
}: {
  kind: StampKind;
  color: string;
  size?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(size * dpr);
    canvas.height = Math.floor(size * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.7;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    const tint = color.startsWith("#") ? `${color}24` : color;
    drawArchIcon(ctx, kind, size / 2, size / 2 + 1, size * 0.36, tint);
  }, [kind, color, size]);
  return <canvas ref={ref} className={styles.glyph} width={size} height={size} aria-hidden="true" />;
});
