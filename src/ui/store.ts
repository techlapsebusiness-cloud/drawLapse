import { create } from "zustand";
import type { SaveState } from "../canvas/autosave";
import { cancelConnect } from "../canvas/connectMode";
import type { CanvasTool } from "../canvas/surface";
import type { Placeable } from "../canvas/catalog";
import { PANEL_NONE, panelReducer, type PanelContext, type PanelEvent } from "./panel";
import { DEFAULTS, KEYS, THEME_INK, encodeSetting, pushRecent, readSettings, type Settings, type Theme } from "./settings";

export type Tool = CanvasTool;
export type PopoverName = "colour" | "size" | "style";

type UIState = Settings & {
  tool: Tool;
  setTool: (tool: Tool) => void;
  panel: PanelContext;
  dispatchPanel: (event: PanelEvent) => void;
  /** A chip chosen by a tap, waiting for a tap on the canvas. */
  armed: Placeable | null;
  arm: (chip: Placeable | null) => void;
  saveState: SaveState;
  setSaveState: (saveState: SaveState) => void;
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
  accountOpen: boolean;
  setAccountOpen: (open: boolean) => void;
  popover: PopoverName | null;
  /** Tapping the open popover's own trigger closes it. */
  togglePopover: (name: PopoverName) => void;
  closePopover: () => void;
  canvasModal: boolean;
  setCanvasModal: (open: boolean) => void;
  set: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  /** Sets the pen colour and moves it to the front of the recent row. */
  pickColor: (color: string) => void;
};

function stored(): Settings {
  try {
    return readSettings((k) => localStorage.getItem(k));
  } catch {
    return DEFAULTS;
  }
}

function persist<K extends keyof Settings>(key: K, value: Settings[K]): void {
  try {
    localStorage.setItem(KEYS[key], encodeSetting(key, value));
  } catch {
    // Private mode or quota: the setting still applies for this session.
  }
}

export const useUI = create<UIState>((set) => ({
  ...stored(),
  tool: "select",
  setTool: (tool) =>
    set((s) => {
      if (tool !== s.tool) cancelConnect();
      return {
        tool,
        panel: tool !== "select" && s.panel.kind === "properties" ? PANEL_NONE : s.panel,
      };
    }),
  panel: PANEL_NONE,
  dispatchPanel: (event) => set((s) => ({ panel: panelReducer(s.panel, event) })),
  armed: null,
  arm: (armed) => set({ armed }),
  saveState: "saved",
  setSaveState: (saveState) => set({ saveState }),
  menuOpen: false,
  setMenuOpen: (menuOpen) => set({ menuOpen }),
  accountOpen: false,
  setAccountOpen: (accountOpen) => set({ accountOpen, menuOpen: false }),
  popover: null,
  togglePopover: (name) => set((s) => ({ popover: s.popover === name ? null : name, canvasModal: false })),
  closePopover: () => set({ popover: null }),
  canvasModal: false,
  setCanvasModal: (canvasModal) => set({ canvasModal, popover: null }),
  set: (key, value) =>
    set((s) => {
      persist(key, value);
      if (key !== "theme" || s.penColor !== THEME_INK[s.theme]) return { [key]: value } as Partial<Settings>;
      const penColor = THEME_INK[value as Theme];
      persist("penColor", penColor);
      return { theme: value as Theme, penColor };
    }),
  pickColor: (color) =>
    set((s) => {
      const recent = pushRecent(s.recent, color);
      persist("penColor", color);
      persist("recent", recent);
      return { penColor: color, recent };
    }),
}));
