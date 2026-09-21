import { redo, undo } from "./history";
import { pruneImageCache } from "./images";
import { markPaperDirty, markWetDirty } from "./scene";
import { pruneSelection } from "./selection";

export function applyUndo(): boolean {
  if (!undo()) return false;
  pruneSelection();
  pruneImageCache();
  markPaperDirty();
  markWetDirty();
  return true;
}

export function applyRedo(): boolean {
  if (!redo()) return false;
  pruneSelection();
  pruneImageCache();
  markPaperDirty();
  markWetDirty();
  return true;
}
