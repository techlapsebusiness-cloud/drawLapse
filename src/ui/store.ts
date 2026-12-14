import { create } from "zustand";
import type { PendingImage } from "../engine/images";
import { persistLive, readStoredLive, setLivePlaying as setEngineLivePlaying } from "../engine/live";
import {
  clearPathFocus as engineClearPathFocus,
  focusPathFromSelection,
  pathFocusIsActive,
  subscribePathFocus,
} from "../engine/pathFocus";
import { markPaperDirty } from "../engine/scene";
import {
  ARCH_REGISTRY,
  ARCH_STAMP_GROUPS,
  ARCH_STAMPS,
  SKETCH_STAMPS,
  isArchStamp,
  isSketchStamp,
  searchPlaceholder,
} from "../engine/stamps";
import {
  persistDrawMode,
  persistPaper,
  readStoredDrawMode,
  readStoredPaper,
  type DrawMode,
  type PaperTheme,
  type Sloppiness,
} from "../engine/theme";

export type { DrawMode };
import type { ConnectorRoute, FillMode, InkLineStyle, ShapeKind, StampKind, Tool } from "../engine/types";

export const SHAPE_GROUP: readonly ShapeKind[] = [
  "rect",
  "circle",
  "diamond",
  "triangle",
  "cylinder",
  "note",
  "frame",
  "stamp",
];

export function isShapeGroupTool(tool: Tool): tool is ShapeKind {
  return (SHAPE_GROUP as readonly string[]).includes(tool);
}

export const INK_COLORS = [
  { hex: "#000000", label: "Black" },
  { hex: "#c0392b", label: "Red" },
  { hex: "#1d4ed8", label: "Blue" },
  { hex: "#2f7d32", label: "Green" },
  { hex: "#e67700", label: "Orange" },
  { hex: "#7048e8", label: "Purple" },
] as const;

export type Smoothness = 0 | 1 | 2;
export type { InkLineStyle };
export type ConnectorEnds = "none" | "arrow" | "both";
export type SelectMode = "box" | "lasso";
export type ToolFlyout = "select" | "shapes" | null;
export type SheetSnap = "peek" | "half" | "full";
export type EraserMode = "object" | "part";
export type ContextMenuState = { x: number; y: number; kind: "selection" | "canvas" };

export const SELECT_MODES: readonly SelectMode[] = ["box", "lasso"];

function readStoredSelectMode(): SelectMode {
  try {
    const value = localStorage.getItem("ic-select-mode");
    if (value === "box" || value === "lasso") return value;
  } catch {
    /* ignore */
  }
  return "box";
}

function persistSelectMode(mode: SelectMode): void {
  try {
    localStorage.setItem("ic-select-mode", mode);
  } catch {
    /* ignore */
  }
}

function readStoredFlag(key: string, fallback: boolean): boolean {
  try {
    const value = localStorage.getItem(key);
    if (value === "0") return false;
    if (value === "1") return true;
  } catch {
    /* ignore */
  }
  return fallback;
}

function persistFlag(key: string, value: boolean): void {
  try {
    localStorage.setItem(key, value ? "1" : "0");
  } catch {
    /* ignore */
  }
}

function readStoredSnap(): SheetSnap {
  try {
    const value = localStorage.getItem("ic-panel-sheet");
    if (value === "peek" || value === "half" || value === "full") return value;
  } catch {
    /* ignore */
  }
  return "peek";
}

function persistSnap(snap: SheetSnap): void {
  try {
    localStorage.setItem("ic-panel-sheet", snap);
  } catch {
    /* ignore */
  }
}

function readRadialPref(): boolean | null {
  try {
    const value = localStorage.getItem("ic-radial");
    if (value === "true") return true;
    if (value === "false") return false;
  } catch {
    /* ignore */
  }
  return null;
}

function persistRadialPref(pref: boolean): void {
  try {
    localStorage.setItem("ic-radial", pref ? "true" : "false");
  } catch {
    /* ignore */
  }
}

function readHintSeen(): boolean {
  try {
    return localStorage.getItem("ic-radial-hint-seen") === "1";
  } catch {
    return false;
  }
}

function isPenOrEraser(tool: Tool): boolean {
  return tool === "pen" || tool === "eraser";
}

export const SMOOTHNESS_LEVELS: { value: Smoothness; label: string; short: string }[] = [
  { value: 0, label: "Sharp", short: "Sharp" },
  { value: 1, label: "Smooth", short: "Smooth" },
  { value: 2, label: "Very smooth", short: "V.smooth" },
];

export const NIB_SIZES: { size: number; label: string }[] = [
  { size: 2, label: "Thin" },
  { size: 3, label: "Fine" },
  { size: 5, label: "Regular" },
  { size: 8, label: "Medium" },
  { size: 12, label: "Bold" },
  { size: 18, label: "Extra bold" },
];

export const STAMPS = SKETCH_STAMPS;
export { ARCH_STAMPS, ARCH_STAMP_GROUPS, ARCH_REGISTRY, searchPlaceholder };

type UIState = {
  tool: Tool;
  color: string;
  nibSize: number;
  smoothness: Smoothness;
  lineStyle: InkLineStyle;
  fill: FillMode;
  recognizeStrokes: boolean;
  highlighter: boolean;
  eraserMode: EraserMode;
  showGrid: boolean;
  shapedNotice: { id: number; label: string } | null;
  connectorDashed: boolean;
  connectorRoute: ConnectorRoute;
  connectorEnds: ConnectorEnds;
  stamp: StampKind;
  lastShapeTool: ShapeKind;
  pendingImage: PendingImage | null;
  pickImageNonce: number;
  paperTheme: PaperTheme;
  sloppiness: Sloppiness;
  drawMode: DrawMode;
  selectMode: SelectMode;
  lastOtherTool: Tool;
  toolFlyout: ToolFlyout;
  livePlaying: boolean;
  pathFocusOn: boolean;
  panelOpen: boolean;
  sheetSnap: SheetSnap;
  setTool: (tool: Tool) => void;
  openPanel: () => void;
  closePanel: () => void;
  togglePanel: () => void;
  setSheetSnap: (sheetSnap: SheetSnap) => void;
  collapseTransientPanel: () => void;
  setColor: (color: string) => void;
  setNibSize: (nibSize: number) => void;
  setSmoothness: (smoothness: Smoothness) => void;
  setLineStyle: (lineStyle: InkLineStyle) => void;
  setFill: (fill: FillMode) => void;
  setRecognizeStrokes: (recognizeStrokes: boolean) => void;
  setHighlighter: (highlighter: boolean) => void;
  setEraserMode: (eraserMode: EraserMode) => void;
  setShowGrid: (showGrid: boolean) => void;
  setPaperTheme: (paperTheme: PaperTheme) => void;
  noteShaped: (label: string) => void;
  dismissShaped: () => void;
  setConnectorDashed: (connectorDashed: boolean) => void;
  setConnectorRoute: (connectorRoute: ConnectorRoute) => void;
  setConnectorEnds: (connectorEnds: ConnectorEnds) => void;
  setStamp: (stamp: StampKind) => void;
  setLastShapeTool: (lastShapeTool: ShapeKind) => void;
  setPendingImage: (pendingImage: PendingImage | null) => void;
  requestPickImage: () => void;
  setDrawMode: (drawMode: DrawMode) => void;
  setSelectMode: (selectMode: SelectMode) => void;
  setToolFlyout: (toolFlyout: ToolFlyout) => void;
  setLivePlaying: (livePlaying: boolean) => void;
  focusPath: () => void;
  clearPathFocus: () => void;
  helpOpen: boolean;
  setHelpOpen: (helpOpen: boolean) => void;
  exportOpen: boolean;
  exportTab: "page" | "video";
  setExportOpen: (exportOpen: boolean, tab?: "page" | "video") => void;
  searchOpen: boolean;
  setSearchOpen: (searchOpen: boolean) => void;
  selectionEditOpen: boolean;
  setSelectionEditOpen: (selectionEditOpen: boolean) => void;
  radialPref: boolean | null;
  setRadialPref: (pref: boolean) => void;
  radialOpen: boolean;
  setRadialOpen: (open: boolean) => void;
  radialHomeOffset: number;
  setRadialHomeOffset: (offset: number) => void;
  radialOptionOffset: number;
  setRadialOptionOffset: (offset: number) => void;
  moreOpen: boolean;
  setMoreOpen: (open: boolean) => void;
  accountOpen: boolean;
  setAccountOpen: (open: boolean) => void;
  documentsOpen: boolean;
  setDocumentsOpen: (open: boolean) => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  stepsOpen: boolean;
  setStepsOpen: (open: boolean) => void;
  minimapOpen: boolean;
  setMinimapOpen: (open: boolean) => void;
  contextMenu: ContextMenuState | null;
  setContextMenu: (menu: ContextMenuState | null) => void;
  radialHintSeen: boolean;
  markRadialHintSeen: () => void;
  sessionStrokes: number;
  noteSessionStroke: () => void;
  archGroupFilter: string | null;
  setArchGroupFilter: (id: string | null) => void;
};

export const useUI = create<UIState>((set) => ({
  tool: "pen",
  color: "#f0ece4",
  nibSize: 5,
  smoothness: 1,
  lineStyle: "solid",
  fill: "none",
  recognizeStrokes: readStoredFlag("ic-recognize", true),
  highlighter: readStoredFlag("ic-highlighter", false),
  eraserMode: readStoredFlag("ic-eraser-part", false) ? "part" : "object",
  showGrid: readStoredFlag("ic-grid", true),
  shapedNotice: null,
  connectorDashed: false,
  connectorRoute: "straight",
  connectorEnds: "arrow",
  stamp: "hex",
  lastShapeTool: "rect",
  lastOtherTool: "select",
  pendingImage: null,
  pickImageNonce: 0,
  paperTheme: readStoredPaper(),
  sloppiness: 2,
  drawMode: readStoredDrawMode(),
  selectMode: readStoredSelectMode(),
  toolFlyout: null,
  livePlaying: readStoredLive(),
  setTool: (tool) =>
    set((s) => ({
      tool,
      pendingImage: tool === "image" ? s.pendingImage : null,
      lastShapeTool: isShapeGroupTool(tool) ? tool : s.lastShapeTool,
      lastOtherTool: isPenOrEraser(tool) ? s.lastOtherTool : tool,
    })),
  setColor: (color) => set({ color }),
  setNibSize: (nibSize) => set({ nibSize }),
  setSmoothness: (smoothness) => {
    set({ smoothness });
    markPaperDirty();
  },
  setLineStyle: (lineStyle) => set({ lineStyle }),
  setFill: (fill) => set({ fill }),
  setRecognizeStrokes: (recognizeStrokes) => {
    persistFlag("ic-recognize", recognizeStrokes);
    set({ recognizeStrokes });
  },
  setHighlighter: (highlighter) => {
    persistFlag("ic-highlighter", highlighter);
    set((s) => ({
      highlighter,
      nibSize: highlighter ? Math.max(s.nibSize, 12) : s.nibSize,
    }));
  },
  setEraserMode: (eraserMode) => {
    persistFlag("ic-eraser-part", eraserMode === "part");
    set({ eraserMode });
  },
  setShowGrid: (showGrid) => {
    persistFlag("ic-grid", showGrid);
    set({ showGrid });
    markPaperDirty();
  },
  setPaperTheme: (paperTheme) => {
    persistPaper(paperTheme);
    if (typeof document !== "undefined") document.documentElement.dataset.paper = paperTheme;
    set({ paperTheme });
    markPaperDirty();
  },
  noteShaped: (label) => set((s) => ({ shapedNotice: { id: (s.shapedNotice?.id ?? 0) + 1, label } })),
  dismissShaped: () => set({ shapedNotice: null }),
  setConnectorDashed: (connectorDashed) => set({ connectorDashed }),
  setConnectorRoute: (connectorRoute) => set({ connectorRoute }),
  setConnectorEnds: (connectorEnds) => set({ connectorEnds }),
  setStamp: (stamp) => set({ stamp }),
  setLastShapeTool: (lastShapeTool) => set({ lastShapeTool }),
  setPendingImage: (pendingImage) => set({ pendingImage }),
  requestPickImage: () => set((s) => ({ tool: "image", pickImageNonce: s.pickImageNonce + 1 })),
  setDrawMode: (drawMode) =>
    set((s) => {
      persistDrawMode(drawMode);
      let stamp = s.stamp;
      if (drawMode === "arch" && !isArchStamp(stamp)) stamp = "server";
      if (drawMode === "sketch" && !isSketchStamp(stamp)) stamp = "hex";
      return {
        drawMode,
        stamp,
        fill: drawMode === "arch" ? "tint" : s.fill,
        lastShapeTool: drawMode === "arch" ? "stamp" : s.lastShapeTool,
        archGroupFilter: drawMode === "arch" ? s.archGroupFilter : null,
      };
    }),
  setSelectMode: (selectMode) => {
    persistSelectMode(selectMode);
    set({ selectMode });
  },
  setToolFlyout: (toolFlyout) => set({ toolFlyout }),
  panelOpen: readStoredFlag("ic-panel-overlay", false),
  sheetSnap: readStoredSnap(),
  openPanel: () =>
    set((s) => {
      persistFlag("ic-panel-overlay", true);
      const sheetSnap: SheetSnap = s.sheetSnap === "peek" ? "half" : s.sheetSnap;
      persistSnap(sheetSnap);
      return { panelOpen: true, sheetSnap };
    }),
  closePanel: () =>
    set(() => {
      persistFlag("ic-panel-overlay", false);
      persistSnap("peek");
      return { panelOpen: false, sheetSnap: "peek" as const };
    }),
  togglePanel: () =>
    set((s) => {
      const panelOpen = !s.panelOpen;
      persistFlag("ic-panel-overlay", panelOpen);
      const sheetSnap: SheetSnap = panelOpen ? (s.sheetSnap === "peek" ? "half" : s.sheetSnap) : "peek";
      persistSnap(sheetSnap);
      return { panelOpen, sheetSnap };
    }),
  setSheetSnap: (sheetSnap) =>
    set(() => {
      persistSnap(sheetSnap);
      persistFlag("ic-panel-overlay", sheetSnap !== "peek");
      return { sheetSnap, panelOpen: sheetSnap !== "peek" };
    }),
  collapseTransientPanel: () =>
    set(() => {
      persistFlag("ic-panel-overlay", false);
      persistSnap("peek");
      return { panelOpen: false, sheetSnap: "peek" as const };
    }),
  setLivePlaying: (livePlaying) => {
    persistLive(livePlaying);
    setEngineLivePlaying(livePlaying);
    set({ livePlaying });
  },
  pathFocusOn: false,
  focusPath: () => {
    focusPathFromSelection();
    set({ pathFocusOn: pathFocusIsActive() });
  },
  clearPathFocus: () => {
    engineClearPathFocus();
    set({ pathFocusOn: false });
  },
  helpOpen: false,
  setHelpOpen: (helpOpen) =>
    set((s) => ({
      helpOpen,
      searchOpen: helpOpen ? false : s.searchOpen,
      exportOpen: helpOpen ? false : s.exportOpen,
    })),
  exportOpen: false,
  exportTab: "page",
  setExportOpen: (exportOpen, tab) =>
    set((s) => ({
      exportOpen,
      exportTab: exportOpen ? (tab ?? "page") : s.exportTab,
      helpOpen: exportOpen ? false : s.helpOpen,
      searchOpen: exportOpen ? false : s.searchOpen,
    })),
  searchOpen: false,
  setSearchOpen: (searchOpen) =>
    set((s) => ({
      searchOpen,
      helpOpen: searchOpen ? false : s.helpOpen,
    })),
  selectionEditOpen: false,
  setSelectionEditOpen: (selectionEditOpen) => {
    set({ selectionEditOpen });
    markPaperDirty();
  },
  radialPref: readRadialPref(),
  setRadialPref: (pref) => {
    persistRadialPref(pref);
    set((s) => ({ radialPref: pref, radialOpen: pref ? s.radialOpen : false }));
  },
  radialOpen: false,
  setRadialOpen: (open) => set({ radialOpen: open }),
  radialHomeOffset: 0,
  setRadialHomeOffset: (offset) => set({ radialHomeOffset: ((offset % 12) + 12) % 12 }),
  radialOptionOffset: 0,
  setRadialOptionOffset: (offset) => set({ radialOptionOffset: ((offset % 360) + 360) % 360 }),
  moreOpen: false,
  setMoreOpen: (open) => set({ moreOpen: open }),
  accountOpen: false,
  setAccountOpen: (open) => set((s) => ({ accountOpen: open, moreOpen: open ? false : s.moreOpen })),
  documentsOpen: false,
  setDocumentsOpen: (open) =>
    set((s) => ({
      documentsOpen: open,
      moreOpen: open ? false : s.moreOpen,
      commandOpen: open ? false : s.commandOpen,
    })),
  commandOpen: false,
  setCommandOpen: (open) =>
    set((s) => ({
      commandOpen: open,
      moreOpen: open ? false : s.moreOpen,
      searchOpen: open ? false : s.searchOpen,
      helpOpen: open ? false : s.helpOpen,
      contextMenu: open ? null : s.contextMenu,
    })),
  stepsOpen: false,
  setStepsOpen: (open) => set({ stepsOpen: open }),
  minimapOpen: readStoredFlag("ic-minimap", false),
  setMinimapOpen: (open) => {
    persistFlag("ic-minimap", open);
    set({ minimapOpen: open });
  },
  contextMenu: null,
  setContextMenu: (contextMenu) => set({ contextMenu }),
  radialHintSeen: readHintSeen(),
  markRadialHintSeen: () => {
    try {
      localStorage.setItem("ic-radial-hint-seen", "1");
    } catch {
      /* ignore */
    }
    set({ radialHintSeen: true });
  },
  sessionStrokes: 0,
  noteSessionStroke: () => set((s) => ({ sessionStrokes: s.sessionStrokes + 1 })),
  archGroupFilter: null,
  setArchGroupFilter: (archGroupFilter) => set({ archGroupFilter }),
}));

if (typeof document !== "undefined") {
  document.documentElement.dataset.paper = readStoredPaper();
}

subscribePathFocus(() => {
  useUI.setState({ pathFocusOn: pathFocusIsActive() });
});
