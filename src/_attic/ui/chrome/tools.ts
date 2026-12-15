import type { Tool } from "../../engine/types";
import { SHAPE_GROUP, isShapeGroupTool } from "../store";

export const CHIP_TOOLS: readonly Tool[] = [
  "hand",
  "select",
  "text",
  ...SHAPE_GROUP,
  "arrow",
  "image",
];

export function toolHasInk(tool: Tool): boolean {
  return (
    tool === "pen" ||
    tool === "arrow" ||
    tool === "text" ||
    (isShapeGroupTool(tool) && tool !== "stamp")
  );
}

export function inkColors() {
  return [
    { hex: "#f0ece4", label: "White" },
    { hex: "#c0392b", label: "Red" },
    { hex: "#1d4ed8", label: "Blue" },
    { hex: "#2f7d32", label: "Green" },
    { hex: "#e67700", label: "Orange" },
    { hex: "#7048e8", label: "Purple" },
  ] as const;
}
