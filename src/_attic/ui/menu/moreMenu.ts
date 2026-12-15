export type MenuIconId =
  | "save"
  | "open"
  | "export"
  | "video"
  | "focus"
  | "search"
  | "laser"
  | "settings"
  | "shortcuts"
  | "radial"
  | "redo"
  | "account"
  | "cut"
  | "copy"
  | "paste"
  | "delete"
  | "group"
  | "ungroup"
  | "front"
  | "back"
  | "lock"
  | "select"
  | "zoom"
  | "grid"
  | "docs";

export type MenuContext = {
  dirty: boolean;
  canFocusPath: boolean;
  pathFocusOn: boolean;
  tool: string;
  helpOpen: boolean;
  searchOpen: boolean;
  radialPref: boolean | null;
  canRadial: boolean;
  compact: boolean;
  /** Compact and Medium: zoom lives in More instead of the bar. */
  zoomInMore: boolean;
  redoEnabled: boolean;
};

export type MenuRow =
  | {
      kind: "action";
      id: string;
      icon: MenuIconId;
      label: string;
      shortcut?: string;
      badge?: "dirty";
      enabled?: (s: MenuContext) => boolean;
      available?: (s: MenuContext) => boolean;
    }
  | {
      kind: "toggle";
      id: string;
      icon: MenuIconId;
      label: string;
      sublabel: string;
      value: (s: MenuContext) => boolean;
      available?: (s: MenuContext) => boolean;
    }
  | { kind: "divider" }
  | { kind: "section"; label: string };

export const MORE_MENU: readonly MenuRow[] = [
  { kind: "section", label: "File" },
  { kind: "action", id: "save", icon: "save", label: "Save", shortcut: "⌘S", badge: "dirty" },
  { kind: "action", id: "open", icon: "open", label: "Open", shortcut: "⌘O" },
  { kind: "action", id: "documents", icon: "docs", label: "Documents" },
  { kind: "action", id: "export", icon: "export", label: "Export & print", shortcut: "⌘P" },
  { kind: "action", id: "video", icon: "video", label: "Export video" },
  { kind: "section", label: "Canvas" },
  {
    kind: "action",
    id: "redo",
    icon: "redo",
    label: "Redo",
    shortcut: "⌘⇧Z",
    available: (s) => s.compact,
    enabled: (s) => s.redoEnabled,
  },
  {
    kind: "action",
    id: "focus",
    icon: "focus",
    label: "Focus path",
    enabled: (s) => s.canFocusPath || s.pathFocusOn,
  },
  { kind: "action", id: "zoom-fit", icon: "zoom", label: "Zoom to fit", available: (s) => s.zoomInMore },
  {
    kind: "action",
    id: "zoom-selection",
    icon: "zoom",
    label: "Zoom to selection",
    available: (s) => s.zoomInMore,
  },
  { kind: "action", id: "search", icon: "search", label: "Find label or note", shortcut: "⌘F" },
  { kind: "action", id: "laser", icon: "laser", label: "Laser pointer", shortcut: "K" },
  { kind: "section", label: "App" },
  { kind: "action", id: "settings", icon: "settings", label: "Settings" },
  {
    kind: "toggle",
    id: "radial",
    icon: "radial",
    label: "Floating toolbar",
    sublabel: "Tools under your hand",
    value: (s) => s.radialPref !== false,
    available: (s) => s.canRadial,
  },
  { kind: "action", id: "shortcuts", icon: "shortcuts", label: "Shortcuts", shortcut: "?" },
  { kind: "action", id: "account", icon: "account", label: "Account" },
];

export function sectionColumns(rows: readonly MenuRow[]): { label: string; rows: MenuRow[] }[] {
  const cols: { label: string; rows: MenuRow[] }[] = [];
  let current: { label: string; rows: MenuRow[] } | null = null;
  for (const row of rows) {
    if (row.kind === "section") {
      current = { label: row.label, rows: [] };
      cols.push(current);
    } else if (row.kind === "divider") {
      continue;
    } else if (current) {
      current.rows.push(row);
    }
  }
  return cols.filter((col) => col.rows.length > 0);
}

export function visibleRows(rows: readonly MenuRow[], ctx: MenuContext): MenuRow[] {
  const out: MenuRow[] = [];
  for (const row of rows) {
    if (row.kind === "action" || row.kind === "toggle") {
      if (row.available && !row.available(ctx)) continue;
    }
    out.push(row);
  }
  return out.filter((row, i, list) => {
    if (row.kind !== "section") return true;
    const next = list.slice(i + 1).find((item) => item.kind !== "divider");
    return next !== undefined && next.kind !== "section";
  });
}
