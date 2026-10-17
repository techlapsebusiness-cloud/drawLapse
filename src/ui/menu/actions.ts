import { applyRedo } from "../../engine/commands";
import { selectionCanFocusPath } from "../../engine/pathFocus";
import { openDocumentFile, saveDocumentFile } from "../../engine/persist";
import { isMacMod } from "../../shortcuts";
import { useUI } from "../store";
import type { MenuContext } from "./moreMenu";

export function shortcutLabel(raw?: string): string | undefined {
  if (!raw) return;
  const mod = isMacMod() ? "⌘" : "Ctrl";
  return raw.replaceAll("⌘", mod);
}

export function runMenuAction(id: string): void {
  const ui = useUI.getState();
  ui.setMoreOpen(false);
  switch (id) {
    case "save":
      void saveDocumentFile();
      break;
    case "open":
      void openDocumentFile();
      break;
    case "export":
      ui.setExportOpen(true, "page");
      break;
    case "video":
      ui.setExportOpen(true, "video");
      break;
    case "redo":
      applyRedo();
      break;
    case "focus":
      if (selectionCanFocusPath()) ui.focusPath();
      else ui.clearPathFocus();
      break;
    case "search":
      ui.setSearchOpen(!ui.searchOpen);
      break;
    case "laser":
      ui.setTool(ui.tool === "laser" ? "select" : "laser");
      break;
    case "shortcuts":
      ui.setHelpOpen(!ui.helpOpen);
      break;
    default:
      break;
  }
}

export function menuContext(extra: {
  canFocusPath: boolean;
  canRadial: boolean;
  compact: boolean;
  redoEnabled: boolean;
}): MenuContext {
  const ui = useUI.getState();
  return {
    dirty: false,
    canFocusPath: extra.canFocusPath,
    pathFocusOn: ui.pathFocusOn,
    tool: ui.tool,
    helpOpen: ui.helpOpen,
    searchOpen: ui.searchOpen,
    radialPref: ui.radialPref,
    canRadial: extra.canRadial,
    compact: extra.compact,
    redoEnabled: extra.redoEnabled,
  };
}
