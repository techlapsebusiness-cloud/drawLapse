import { INK_LINE_STYLES } from "../../engine/inkStyle";
import { ARCH_STAMP_GROUPS } from "../../engine/stamps";
import type { ConnectorRoute, FillMode, InkLineStyle, ShapeKind, Tool } from "../../engine/types";
import { NIB_SIZES, type ConnectorEnds, type DrawMode } from "../store";
import { inkColors } from "../chrome/tools";

export type OptionGroup =
  | { kind: "ink"; values: readonly { hex: string; label: string }[] }
  | { kind: "nib"; values: readonly number[] }
  | { kind: "lineStyle"; values: readonly InkLineStyle[] }
  | { kind: "shapeKind"; values: readonly ShapeKind[] }
  | { kind: "fillTint"; values: readonly FillMode[] }
  | { kind: "route"; values: readonly ConnectorRoute[] }
  | { kind: "head"; values: readonly ConnectorEnds[] }
  | { kind: "textSize"; values: readonly number[] }
  | { kind: "textStyle"; values: readonly ("bold" | "italic")[] }
  | { kind: "eraserSize"; values: readonly number[] }
  | { kind: "archGroup"; values: readonly { id: string; label: string }[] };

const INK = inkColors();
const NIBS = NIB_SIZES.map((n) => n.size);
const SHAPES: readonly ShapeKind[] = [
  "rect",
  "circle",
  "diamond",
  "triangle",
  "cylinder",
  "note",
  "frame",
  "stamp",
];
const FILLS: readonly FillMode[] = ["none", "tint", "solid"];
export const ROUTES: readonly ConnectorRoute[] = ["straight", "curve", "z"];
export const HEADS: readonly ConnectorEnds[] = ["none", "arrow", "both"];
const TEXT_SIZES = [16, 20, 24, 32] as const;
const TEXT_STYLES = ["bold", "italic"] as const;
const ERASERS = [4, 10, 20, 36] as const;
const ARCH = ARCH_STAMP_GROUPS.map((g) => ({ id: g.id, label: g.label }));

export const TOOL_OPTIONS: Partial<Record<Tool | "shapes", OptionGroup[]>> = {
  pen: [
    { kind: "lineStyle", values: INK_LINE_STYLES },
    { kind: "ink", values: INK },
    { kind: "nib", values: NIBS },
  ],
  shapes: [
    { kind: "shapeKind", values: SHAPES },
    { kind: "fillTint", values: FILLS },
  ],
  arrow: [
    { kind: "route", values: ROUTES },
    { kind: "head", values: HEADS },
    { kind: "ink", values: INK },
  ],
  text: [
    { kind: "textSize", values: TEXT_SIZES },
    { kind: "textStyle", values: TEXT_STYLES },
    { kind: "ink", values: INK },
  ],
  eraser: [{ kind: "eraserSize", values: ERASERS }],
};

export function optionCount(groups: OptionGroup[]): number {
  return groups.reduce((sum, g) => sum + g.values.length, 0);
}

const GEOMETRIC: readonly Tool[] = ["rect", "circle", "diamond", "triangle", "cylinder"];

export function optionsFor(tool: Tool, drawMode: DrawMode): OptionGroup[] {
  if (tool === "stamp" && drawMode === "arch") return [{ kind: "archGroup", values: ARCH }];
  if (tool === "pen") return capGroups(TOOL_OPTIONS.pen ?? [], 17);
  if (tool === "eraser") return capGroups(TOOL_OPTIONS.eraser ?? []);
  if (tool === "arrow") return capGroups(TOOL_OPTIONS.arrow ?? []);
  if (tool === "text") return capGroups(TOOL_OPTIONS.text ?? []);
  if ((GEOMETRIC as readonly string[]).includes(tool)) return capGroups(TOOL_OPTIONS.shapes ?? []);
  return [];
}

export function capGroups(groups: OptionGroup[], cap = 12): OptionGroup[] {
  const out: OptionGroup[] = [];
  let used = 0;
  for (const group of groups) {
    const room = cap - used;
    if (room <= 0) break;
    if (group.values.length <= room) {
      out.push(group);
      used += group.values.length;
    } else {
      out.push({ ...group, values: group.values.slice(0, room) } as OptionGroup);
      used = cap;
    }
  }
  return out;
}
