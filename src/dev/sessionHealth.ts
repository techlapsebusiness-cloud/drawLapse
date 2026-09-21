import { isFrameSleeping, getLastFrameMs, isTabHidden } from "../engine/frame";
import { MAX_UNDO, redoDepth, undoDepth } from "../engine/history";
import { isLivePlaying, liveHasWork } from "../engine/live";
import { laserHasWork } from "../engine/laser";
import { getPersistStats } from "../engine/persist";
import { scene } from "../engine/scene";

export type SessionHealth = {
  sleeping: boolean;
  lastFrameMs: number;
  hidden: boolean;
  live: boolean;
  liveWork: boolean;
  laser: boolean;
  strokes: number;
  points: number;
  shapes: number;
  connectors: number;
  undo: number;
  redo: number;
  maxUndo: number;
  lastSaveMs: number;
  idbOpenCount: number;
  heapMb: number | null;
};

function heapMb(): number | null {
  const mem = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
  if (!mem) return null;
  return mem.usedJSHeapSize / (1024 * 1024);
}

export function readSessionHealth(): SessionHealth {
  let points = 0;
  for (const stroke of scene.strokes) points += stroke.points.length;
  const persist = getPersistStats();
  return {
    sleeping: isFrameSleeping(),
    lastFrameMs: getLastFrameMs(),
    hidden: isTabHidden(),
    live: isLivePlaying(),
    liveWork: liveHasWork(),
    laser: laserHasWork(),
    strokes: scene.strokes.length,
    points,
    shapes: scene.shapes.length,
    connectors: scene.connectors.length,
    undo: undoDepth(),
    redo: redoDepth(),
    maxUndo: MAX_UNDO,
    lastSaveMs: persist.lastSaveMs,
    idbOpenCount: persist.idbOpenCount,
    heapMb: heapMb(),
  };
}

/** Budgets from the long-session smoothness plan. */
export function sessionBudgetNotes(h: SessionHealth): string[] {
  const notes: string[] = [];
  if (!h.live && !h.laser && !h.sleeping && !h.hidden) notes.push("rAF should sleep when Live is off");
  if (h.undo > h.maxUndo) notes.push("undo exceeded cap");
  if (h.idbOpenCount > 1) notes.push("IndexedDB opened more than once");
  if (h.lastFrameMs > 16) notes.push("last frame over 16ms");
  return notes;
}
