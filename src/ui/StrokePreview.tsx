import { useLayoutEffect, useRef } from "react";
import { paintPreview } from "../canvas/render";
import type { StrokeStyle } from "../canvas/scene";

type Props = {
  width: number;
  style: StrokeStyle;
  color: string;
  opacity?: number;
  shape?: "wave" | "flat";
  /** CSS size of the preview box. */
  w: number;
  h: number;
};

/** A stroke drawn by the same outline and dash code as the page, so a preview cannot drift from the ink. */
export function StrokePreview({ width, style, color, opacity = 1, shape = "flat", w, h }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    if (ref.current) paintPreview(ref.current, { color, width, style, opacity }, shape);
  }, [width, style, color, opacity, shape, w, h]);
  return <canvas ref={ref} style={{ width: w, height: h, display: "block" }} aria-hidden="true" />;
}
