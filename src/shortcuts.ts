import type { Tool } from "./engine/types";
import type { SelectMode } from "./ui/store";

export type ToolShortcut = {
  id: Tool;
  label: string;
  /** Key drawn on the toolbar button. */
  badge: string;
  /** Keys shown in tooltips, e.g. "V or 1". */
  hint: string;
  codes: readonly string[];
};

export const TOOL_SHORTCUTS: readonly ToolShortcut[] = [
  { id: "hand", label: "Hand", badge: "H", hint: "H", codes: ["KeyH"] },
  { id: "select", label: "Select", badge: "V", hint: "V or 1", codes: ["KeyV", "Digit1"] },
  { id: "pen", label: "Pencil", badge: "P", hint: "P or 7", codes: ["KeyP", "Digit7", "KeyX"] },
  { id: "eraser", label: "Eraser", badge: "E", hint: "E or 0", codes: ["KeyE", "Digit0"] },
  { id: "circle", label: "Circle", badge: "O", hint: "O or 4", codes: ["KeyO", "Digit4"] },
  { id: "rect", label: "Rectangle", badge: "R", hint: "R or 2", codes: ["KeyR", "Digit2"] },
  { id: "triangle", label: "Triangle", badge: "", hint: "S then 4", codes: [] },
  { id: "diamond", label: "Diamond", badge: "D", hint: "D or 3", codes: ["KeyD", "Digit3"] },
  { id: "cylinder", label: "Cylinder", badge: "Y", hint: "Y", codes: ["KeyY"] },
  { id: "arrow", label: "Arrow", badge: "A", hint: "A or 5", codes: ["KeyA", "Digit5"] },
  { id: "text", label: "Text", badge: "T", hint: "T or 8", codes: ["KeyT", "Digit8"] },
  { id: "note", label: "Note", badge: "N", hint: "N", codes: ["KeyN"] },
  { id: "frame", label: "Frame", badge: "F", hint: "F", codes: ["KeyF"] },
  { id: "stamp", label: "Stamp", badge: "G", hint: "G", codes: ["KeyG"] },
  { id: "image", label: "Image", badge: "I", hint: "I", codes: ["KeyI"] },
  { id: "laser", label: "Laser pointer", badge: "K", hint: "K", codes: ["KeyK"] },
];

const CODE_TO_TOOL = new Map<string, Tool>();
for (const tool of TOOL_SHORTCUTS) {
  for (const code of tool.codes) CODE_TO_TOOL.set(code, tool.id);
}

export function toolFromCode(code: string): Tool | null {
  return CODE_TO_TOOL.get(code) ?? null;
}

/** True when a key should type into a field instead of changing the tool. */
export function isTypingTarget(node: EventTarget | null | undefined): boolean {
  if (!node || typeof node !== "object") return false;
  if ("isContentEditable" in node && Boolean((node as { isContentEditable?: boolean }).isContentEditable)) return true;
  const tag = "tagName" in node ? String((node as { tagName?: string }).tagName ?? "").toUpperCase() : "";
  return tag === "INPUT" || tag === "TEXTAREA";
}

export function flyoutDigitIndex(code: string): number | null {
  if (!/^Digit[0-9]$/.test(code) && !/^Numpad[0-9]$/.test(code)) return null;
  const n = Number(code.slice(-1));
  if (!Number.isInteger(n) || n < 1 || n > 9) return null;
  return n - 1;
}

export function toolShortcut(id: Tool): ToolShortcut | undefined {
  return TOOL_SHORTCUTS.find((item) => item.id === id);
}

export function isMacMod(): boolean {
  return typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
}

export function modKey(): string {
  return isMacMod() ? "⌘" : "Ctrl";
}

export function toolTitle(id: Tool): string {
  const item = toolShortcut(id);
  if (!item) return id;
  return `${item.label} — ${item.hint}`;
}

export function getToolHint(
  tool: Tool,
  selectMode: SelectMode = "box",
  recognizeStrokes = false,
): string {
  switch (tool) {
    case "hand":
      return `Drag to pan · pinch or ${modKey()}-scroll to zoom`;
    case "select":
      return selectMode === "lasso"
        ? "Draw a loop to select · click to pick · Shift adds"
        : "Click to select · drag to move · circle handle to rotate · Shift snaps 15°";
    case "pen":
      return recognizeStrokes
        ? "Draw freely — closed loops become shapes · Marker mode in the side panel"
        : "Draw freely — ink is not turned into shapes · Marker mode in the side panel";
    case "eraser":
      return "Drag over marks to remove them · Object or Part in the side panel";
    case "circle":
      return "Drag to place · hold Shift for a perfect circle";
    case "rect":
      return "Drag to place · hold Shift for a square";
    case "triangle":
    case "diamond":
    case "cylinder":
      return "Drag to place · hold Shift for equal sides";
    case "arrow":
      return "Click a shape, then click another to connect · Straight / Curve / Z in the side panel · drag the center handle to bend";
    case "note":
      return "Drag a sticky note · double-click to type";
    case "text":
      return "Click the canvas to type";
    case "frame":
      return "Drag a titled region — items inside move with it";
    case "stamp":
      return "Pick an icon then drag to place";
    case "image":
      return "Choose an image, then click or drag to place · drop or paste also works";
    case "laser":
      return "Hold and drag — the red trail fades, nothing is saved";
  }
}

export type ShortcutRow = { keys: string[]; action: string };

export function selectToolTitle(mode: SelectMode): string {
  return mode === "lasso" ? "Lasso — L" : toolTitle("select");
}

export function helpSections(): { title: string; rows: ShortcutRow[] }[] {
  const mod = modKey();
  const toolRows: ShortcutRow[] = [];
  for (const tool of TOOL_SHORTCUTS) {
    toolRows.push({
      keys: tool.hint.split(" or "),
      action: tool.label,
    });
    if (tool.id === "select") {
      toolRows.push({ keys: ["L"], action: "Lasso select" });
      toolRows.push({ keys: ["V", "V"], action: "Select menu" });
      toolRows.push({ keys: ["V then 1–2"], action: "Box or lasso in the menu" });
    }
    if (tool.id === "rect") {
      toolRows.push({ keys: ["S"], action: "Shapes menu" });
      toolRows.push({ keys: ["S then 1–8"], action: "Pick a shape in the menu" });
    }
  }
  return [
    {
      title: "Tools",
      rows: toolRows,
    },
    {
      title: "Edit",
      rows: [
        { keys: [`${mod}Z`], action: "Undo" },
        { keys: [`${mod}⇧Z`], action: "Redo" },
        { keys: [`${mod}Y`], action: "Redo" },
        { keys: [`${mod}C`], action: "Copy" },
        { keys: [`${mod}X`], action: "Cut" },
        { keys: [`${mod}V`], action: "Paste" },
        { keys: [`${mod}D`], action: "Duplicate" },
        { keys: [`${mod}A`], action: "Select all" },
        { keys: ["Del"], action: "Delete" },
        { keys: ["Esc"], action: "Close menu or clear selection" },
        { keys: [`${mod}B`], action: "Bold while typing" },
        { keys: [`${mod}I`], action: "Italic while typing" },
        { keys: [`${mod}U`], action: "Underline while typing" },
      ],
    },
    {
      title: "Canvas",
      rows: [
        { keys: ["Space"], action: "Hold to pan" },
        { keys: [`${mod}+`], action: "Zoom in" },
        { keys: [`${mod}−`], action: "Zoom out" },
        { keys: [`${mod}0`], action: "Reset zoom" },
        { keys: ["Shift"], action: "Equal sides / snap rotate 15° / add to selection" },
        { keys: ["["], action: "Rotate left 15°" },
        { keys: ["]"], action: "Rotate right 15°" },
        { keys: ["Alt"], action: "Duplicate while dragging" },
        { keys: [`${mod}P`], action: "Export & print" },
        { keys: [`${mod}S`], action: "Save canvas file" },
        { keys: [`${mod}O`], action: "Open canvas file" },
        { keys: [`${mod}K`], action: "Command palette" },
        { keys: [`${mod}G`], action: "Group" },
        { keys: [`${mod}⇧G`], action: "Ungroup" },
        { keys: [`${mod}1`], action: "Zoom to selection" },
        { keys: [`${mod}⇧0`], action: "Zoom to fit" },
        { keys: [`${mod}F`], action: "Search text" },
        { keys: ["I"], action: "Import image" },
        { keys: ["Drop / paste"], action: "Place an image on the canvas" },
        { keys: [`${mod}]`], action: "Bring forward" },
        { keys: [`${mod}[`], action: "Send back" },
        { keys: ["?"], action: "Keyboard shortcuts" },
      ],
    },
    {
      title: "Touch",
      rows: [
        { keys: ["2 fingers"], action: "Tap to undo · pinch to zoom" },
        { keys: ["3 fingers"], action: "Tap to redo" },
      ],
    },
  ];
}
