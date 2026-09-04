import { create } from "zustand";
import type { Tool } from "../engine/types";

type UIState = {
  tool: Tool;
  color: string;
  nibSize: number;
  setTool: (tool: Tool) => void;
};

export const useUI = create<UIState>((set) => ({
  tool: "pen",
  color: "#000000",
  nibSize: 6,
  setTool: (tool) => set({ tool }),
}));
