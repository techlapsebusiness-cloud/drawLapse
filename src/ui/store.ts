import { create } from "zustand";
import type { SaveState } from "../canvas/autosave";
import type { CanvasTool } from "../canvas/surface";
import { PANEL_NONE, panelReducer, type PanelContext, type PanelEvent } from "./panel";

export type Tool = CanvasTool;

type UIState = {
  tool: Tool;
  setTool: (tool: Tool) => void;
  panel: PanelContext;
  dispatchPanel: (event: PanelEvent) => void;
  saveState: SaveState;
  setSaveState: (saveState: SaveState) => void;
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
  accountOpen: boolean;
  setAccountOpen: (open: boolean) => void;
};

export const useUI = create<UIState>((set) => ({
  tool: "pencil",
  setTool: (tool) => set((s) => ({ tool, panel: tool === "select" ? s.panel : PANEL_NONE })),
  panel: PANEL_NONE,
  dispatchPanel: (event) => set((s) => ({ panel: panelReducer(s.panel, event) })),
  saveState: "saved",
  setSaveState: (saveState) => set({ saveState }),
  menuOpen: false,
  setMenuOpen: (menuOpen) => set({ menuOpen }),
  accountOpen: false,
  setAccountOpen: (accountOpen) => set({ accountOpen, menuOpen: false }),
}));
