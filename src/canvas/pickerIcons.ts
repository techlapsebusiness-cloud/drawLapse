import { ICONS, type IconName } from "../assets/icons/icons";

/**
 * Chrome icons stay out of the node picker. The list is the filter; the picker
 * itself is the registry minus this set, plus a none cell.
 */
export const UI_ICONS: ReadonlySet<string> = new Set([
  "select",
  "pan",
  "pencil",
  "eraser",
  "arrow",
  "frame",
  "text",
  "copy",
  "delete",
  "image",
  "laser",
  "lasso",
  "lineSolid",
  "lineDashed",
  "lineDotted",
  "lineZigzag",
  "lineWavy",
  "routeStraight",
  "routeCurve",
  "routeElbow",
  "endsNone",
  "endsEnd",
  "endsBoth",
  "play",
  "pause",
  "undo",
  "redo",
  "tools",
  "canvas",
  "caret",
  "more",
  "menu",
  "close",
  "save",
  "open",
  "export",
  "share",
  "video",
  "focus",
  "search",
  "settings",
  "shortcuts",
  "account",
  "cut",
  "paste",
  "group",
  "ungroup",
  "front",
  "back",
  "lock",
  "selectAll",
  "zoomIn",
  "zoomOut",
  "grid",
  "docs",
  "note",
]);

/** None first, then every registered icon that is not a UI icon. */
export function pickerIcons(): readonly (IconName | null)[] {
  const icons = (Object.keys(ICONS) as IconName[]).filter((name) => !UI_ICONS.has(name));
  return [null, ...icons];
}
