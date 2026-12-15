import type { IconName } from "../assets/icons/icons";
import type { SaveState } from "../canvas/autosave";
import type { Tool } from "./store";

/** Adding a tool means adding an entry here, not changing the chrome. */
export const RAIL_GROUPS: readonly (readonly { tool: Tool; label: string; key: string; icon: IconName }[])[] = [
  [
    { tool: "select", label: "Select", key: "V", icon: "select" },
    { tool: "pan", label: "Pan", key: "H", icon: "pan" },
  ],
  [
    { tool: "pencil", label: "Pencil", key: "P", icon: "pencil" },
    { tool: "eraser", label: "Eraser", key: "E", icon: "eraser" },
  ],
];

export const SAVE_LABEL: Record<SaveState, string> = {
  saved: "Saved",
  saving: "Saving…",
  unsaved: "Unsaved",
  error: "Save failed",
  blocked: "Not saving: newer file",
};

/** Shown disabled from the first build so the shell's final shape is visible. */
export const COMING = {
  snap: "Snap — coming soon",
  export: "Export — coming soon: SVG, PNG and PDF of the page",
  share: "Share — coming soon",
  play: "Play — coming soon: replay strokes in the order they were drawn",
  settings: "Settings — coming soon",
} as const;
