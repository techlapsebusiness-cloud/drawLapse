import type { DrawMode } from "../../engine/theme";
import type { Tool } from "../../engine/types";

/**
 * The library is the default. Annotate and the eraser take the panel when those tools are active;
 * the arrow tool adds its options above the library.
 */
export type PanelContext = { kind: "archLibrary" } | { kind: "arrow" } | { kind: "pencil" } | { kind: "eraser" };

export function panelContext(tool: Tool, _drawMode: DrawMode): PanelContext {
  if (tool === "pen") return { kind: "pencil" };
  if (tool === "eraser") return { kind: "eraser" };
  if (tool === "arrow") return { kind: "arrow" };
  return { kind: "archLibrary" };
}
