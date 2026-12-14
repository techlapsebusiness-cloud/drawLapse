import type { DrawMode } from "../../engine/theme";
import type { Tool } from "../../engine/types";

/** One panel body. Arch mode owns the panel; a tool never stacks on top of it. */
export type PanelContext =
  | { kind: "archLibrary" }
  | { kind: "pencil" }
  | { kind: "eraser" }
  | { kind: "arrow" }
  | { kind: "text" }
  | { kind: "shape" }
  | { kind: "stamp" }
  | { kind: "laser" }
  | { kind: "image" }
  | { kind: "hand" }
  | { kind: "select" };

export function panelContext(tool: Tool, drawMode: DrawMode): PanelContext {
  if (drawMode === "arch") return { kind: "archLibrary" };
  switch (tool) {
    case "pen":
      return { kind: "pencil" };
    case "eraser":
      return { kind: "eraser" };
    case "arrow":
      return { kind: "arrow" };
    case "text":
      return { kind: "text" };
    case "stamp":
      return { kind: "stamp" };
    case "laser":
      return { kind: "laser" };
    case "image":
      return { kind: "image" };
    case "hand":
      return { kind: "hand" };
    case "select":
      return { kind: "select" };
    case "rect":
    case "circle":
    case "diamond":
    case "triangle":
    case "cylinder":
    case "note":
    case "frame":
      return { kind: "shape" };
    default: {
      const unreachable: never = tool;
      return unreachable;
    }
  }
}
