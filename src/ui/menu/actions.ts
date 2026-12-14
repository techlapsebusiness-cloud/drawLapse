import { applyRedo } from "../../engine/commands";
import { getViewportSize } from "../../engine/render";
import { fitToContent } from "../../engine/camera";
import { bringToFront, sendToBack, zoomToSelection } from "../../engine/layout";
import { groupSelection, ungroupSelection } from "../../engine/groups";
import { selectionCanFocusPath } from "../../engine/pathFocus";
import { openDocumentFile, saveDocumentFile } from "../../engine/persist";
import {
  copySelection,
  cutSelection,
  deleteSelection,
  duplicateSelection,
  pasteClipboard,
  selectAll,
  toggleLockSelection,
} from "../../engine/selection";
import { isMacMod } from "../../shortcuts";
import { useUI } from "../store";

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
    case "settings":
      ui.setSettingsOpen(true);
      break;
    case "shortcuts":
      ui.setHelpOpen(!ui.helpOpen);
      break;
    case "account":
      ui.setAccountOpen(true);
      break;
    case "documents":
      ui.setDocumentsOpen(true);
      break;
    case "cut":
      cutSelection();
      break;
    case "copy":
      copySelection();
      break;
    case "paste":
      pasteClipboard();
      break;
    case "duplicate":
      duplicateSelection();
      break;
    case "delete":
      deleteSelection();
      break;
    case "group":
      groupSelection();
      break;
    case "ungroup":
      ungroupSelection();
      break;
    case "front":
      bringToFront();
      break;
    case "back":
      sendToBack();
      break;
    case "lock":
      toggleLockSelection();
      break;
    case "select-all":
      selectAll();
      break;
    case "zoom-fit": {
      const view = getViewportSize();
      fitToContent(view.width || 800, view.height || 600, 72);
      break;
    }
    case "zoom-selection":
      zoomToSelection();
      break;
    case "grid":
      ui.setShowGrid(!ui.showGrid);
      break;
    case "steps":
      ui.setStepsOpen(!ui.stepsOpen);
      break;
    case "minimap":
      ui.setMinimapOpen(!ui.minimapOpen);
      break;
    default:
      break;
  }
}

