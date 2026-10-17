import type { TraceEvent } from "./traceTypes";

const WIDTHS: Record<string, number> = {
  thin: 2,
  fine: 3,
  regular: 5,
  medium: 8,
  bold: 12,
  "extra bold": 18,
  extrabold: 18,
};

export function mapTool(value: string): string {
  if (value === "pencil") return "pen";
  return value;
}

export async function applyTraceEvent(event: TraceEvent): Promise<void> {
  if (event.type !== "tool" && event.type !== "option") return;
  const { useUI } = await import("../../ui/store");
  const ui = useUI.getState();
  if (event.type === "tool") {
    ui.setTool(mapTool(event.value) as never);
    return;
  }
  if (event.key === "width") {
    const raw = event.value;
    const size = typeof raw === "number" ? raw : WIDTHS[String(raw).toLowerCase()] ?? Number(raw);
    if (Number.isFinite(size)) ui.setNibSize(size);
    return;
  }
  if (event.key === "smoothness") ui.setSmoothness(Number(event.value) as 0 | 1 | 2);
  if (event.key === "lineStyle") {
    const value = String(event.value);
    if (value === "solid" || value === "dotted" || value === "dashed" || value === "zigzag" || value === "wavy") {
      ui.setLineStyle(value);
    }
  }
  if (event.key === "color") ui.setColor(String(event.value));
  if (event.key === "fill") ui.setFill(event.value === "tint" ? "tint" : "none");
  if (event.key === "route") ui.setConnectorRoute(event.value as never);
  if (event.key === "dashed") ui.setConnectorDashed(Boolean(event.value));
  if (event.key === "heads") ui.setConnectorEnds(event.value as never);
  if (event.key === "stamp") ui.setStamp(event.value as never);
  if (event.key === "mode") ui.setDrawMode(event.value === "arch" ? "arch" : "sketch");
}
