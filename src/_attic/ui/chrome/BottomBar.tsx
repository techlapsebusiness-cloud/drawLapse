import { applyRedo, applyUndo } from "../../engine/commands";
import type { Ref } from "react";
import { useState, useSyncExternalStore } from "react";
import { fitToContent, zoomAt } from "../../engine/camera";
import { canRedo, canUndo } from "../../engine/history";
import { zoomToSelection } from "../../engine/layout";
import { dropImageBlobs, getPersistError, getPersistWarning, isDocDirty, saveDocumentFile, subscribePersist, getPersistEpoch } from "../../engine/persist";
import { getViewportSize } from "../../engine/render";
import { getCameraEpoch, markPaperDirty, scene, subscribeCamera } from "../../engine/scene";
import { modKey, toolTitle } from "../../shortcuts";
import { CaretIcon, PlayIcon, RedoIcon, ToolIcon, ToolsIcon, UndoIcon } from "../icons";
import { useUI, type SheetSnap } from "../store";
import { InkChip } from "./InkChip";
import { MoreMenu } from "./MoreMenu";
import { ToolChip } from "./ToolChip";
import type { Chrome, SizeClass } from "./useChrome";
import type { Tool } from "../../engine/types";
import styles from "./chrome.module.css";

export function BottomBar({
  chrome,
  barRef,
  onPickTool,
}: {
  chrome: Chrome;
  barRef: Ref<HTMLDivElement>;
  onPickTool: (id: Tool) => void;
}) {
  const tool = useUI((s) => s.tool);
  const toolLocked = useUI((s) => s.toolLocked);
  const lock = (id: Tool): void => {
    useUI.getState().setTool(id);
    useUI.getState().lockTool();
  };
  const livePlaying = useUI((s) => s.livePlaying);
  const setLivePlaying = useUI((s) => s.setLivePlaying);
  const setExportOpen = useUI((s) => s.setExportOpen);
  const searchOpen = useUI((s) => s.searchOpen);
  const setSearchOpen = useUI((s) => s.setSearchOpen);
  const undoEnabled = canUndo();
  const redoEnabled = canRedo();
  const mod = modKey();
  const tier = barTier(chrome.sizeClass);
  const compact = chrome.compact;
  const offset = chrome.creaseOffset;
  useSyncExternalStore(subscribePersist, getPersistEpoch, getPersistEpoch);
  useSyncExternalStore(subscribeCamera, getCameraEpoch, getCameraEpoch);
  const persistError = getPersistError();
  const persistWarning = getPersistWarning();
  const setCommandOpen = useUI((s) => s.setCommandOpen);
  const stepsOpen = useUI((s) => s.stepsOpen);
  const setStepsOpen = useUI((s) => s.setStepsOpen);
  const sheetSnap = useUI((s) => s.sheetSnap);
  const setSheetSnap = useUI((s) => s.setSheetSnap);

  const undo = (
    <button
      type="button"
      className={styles.btn}
      aria-label="Undo"
      title={`Undo — ${mod}Z`}
      disabled={!undoEnabled}
      onClick={() => applyUndo()}
    >
      <UndoIcon />
    </button>
  );
  const play = (
    <button
      type="button"
      className={`${styles.btn} ${styles.play}`}
      aria-label={livePlaying ? "Pause live diagram" : "Play live diagram"}
      aria-pressed={livePlaying}
      title={livePlaying ? "Pause live diagram" : "Play live diagram"}
      onClick={() => setLivePlaying(!livePlaying)}
    >
      <PlayIcon playing={livePlaying} />
    </button>
  );
  const more = <MoreMenu chrome={chrome} compact={compact} />;

  if (tier === "compact") {
    return (
      <div
        className={styles.bar}
        data-mode={chrome.barMode}
        data-pointer={chrome.pointer}
        data-tier={tier}
        ref={barRef}
        role="toolbar"
        aria-label="Canvas tools"
      >
        <div className={styles.cluster}>
          {undo}
          {play}
          <ToolChip chrome={chrome} onPick={onPickTool} active />
          <button
            type="button"
            className={styles.btn}
            aria-label="Tools"
            aria-expanded={sheetSnap === "half" || sheetSnap === "full"}
            title="Tool options"
            onClick={() => setSheetSnap(toolsSlotSnap(sheetSnap))}
          >
            <ToolsIcon />
          </button>
          {more}
        </div>
      </div>
    );
  }

  return (
    <div
      className={styles.bar}
      data-mode={chrome.barMode}
      data-pointer={chrome.pointer}
      data-tier={tier}
      ref={barRef}
      role="toolbar"
      aria-label="Canvas tools"
    >
      <div className={styles.cluster} style={offset ? { transform: `translateX(${offset}px)` } : undefined}>
        {undo}
        <button
          type="button"
          className={styles.btn}
          aria-label="Redo"
          title={`Redo — ${mod}⇧Z`}
          disabled={!redoEnabled}
          onClick={() => applyRedo()}
        >
          <RedoIcon />
        </button>
        <span className={styles.divider} aria-hidden="true" />
        {play}
        <span className={styles.divider} aria-hidden="true" />
        <button
          type="button"
          className={styles.btn}
          aria-label={toolTitle("pen")}
          aria-pressed={tool === "pen"}
          title={toolTitle("pen")}
          onClick={() => onPickTool("pen")}
          onDoubleClick={() => lock("pen")}
        >
          <ToolIcon id="pen" />
          {toolLocked && tool === "pen" ? <span className={styles.lockBadge}>LOCK</span> : null}
        </button>
        <button
          type="button"
          className={styles.btn}
          aria-label={toolTitle("eraser")}
          aria-pressed={tool === "eraser"}
          title={toolTitle("eraser")}
          onClick={() => onPickTool("eraser")}
          onDoubleClick={() => lock("eraser")}
        >
          <ToolIcon id="eraser" />
          {toolLocked && tool === "eraser" ? <span className={styles.lockBadge}>LOCK</span> : null}
        </button>
        <ToolChip chrome={chrome} onPick={onPickTool} />
        <InkChip />
        {chrome.inlineCluster ? (
          <>
            <span className={styles.divider} aria-hidden="true" />
            <button type="button" className={styles.clusterBtn} onClick={() => void saveDocumentFile()}>
              Save{isDocDirty() ? " •" : ""}
            </button>
            <span className={styles.split}>
              <button type="button" className={styles.clusterBtn} onClick={() => setExportOpen(true, "page")}>
                Export
              </button>
              <button
                type="button"
                className={styles.exportCaret}
                aria-label="Export video"
                title="Export video"
                onClick={() => setExportOpen(true, "video")}
              >
                <CaretIcon />
              </button>
            </span>
            <button
              type="button"
              className={styles.clusterBtn}
              aria-pressed={searchOpen}
              onClick={() => setSearchOpen(!searchOpen)}
            >
              Search
            </button>
          </>
        ) : null}
        {tier === "full" ? (
          <>
            <span className={styles.divider} aria-hidden="true" />
            <ZoomChip compact={compact} />
            <button
              type="button"
              className={styles.clusterBtn}
              aria-pressed={stepsOpen}
              title="Build-up steps"
              onClick={() => setStepsOpen(!stepsOpen)}
            >
              Steps
            </button>
            <button type="button" className={styles.clusterBtn} title={`Commands — ${mod}K`} onClick={() => setCommandOpen(true)}>
              ⌘K
            </button>
          </>
        ) : null}
        {persistError ? (
          <button
            type="button"
            className={styles.clusterBtn}
            title={persistError}
            onClick={() => {
              if (persistWarning === "quota") void dropImageBlobs();
              else void saveDocumentFile();
            }}
          >
            {persistWarning === "quota" ? "Storage full" : "Not saving"}
          </button>
        ) : null}
        {more}
      </div>
    </div>
  );
}

/** The Tools slot brings a hidden sheet back to Peek, and otherwise opens it at Half. */
export function toolsSlotSnap(current: SheetSnap): SheetSnap {
  return current === "hidden" ? "peek" : "half";
}

export type BarTier = "compact" | "medium" | "full";

/** Compact: 5 slots. Medium: 8 slots. Expanded and up: the full dock. */
export function barTier(sizeClass: SizeClass): BarTier {
  if (sizeClass === "compact") return "compact";
  if (sizeClass === "medium") return "medium";
  return "full";
}

function ZoomChip({ compact }: { compact: boolean }) {
  const [open, setOpen] = useState(false);
  const pct = Math.round(scene.camera.scale * 100);
  const fit = (): void => {
    const view = getViewportSize();
    fitToContent(view.width || 800, view.height || 600, 72);
    markPaperDirty();
    setOpen(false);
  };
  return (
    <div style={{ position: "relative" }}>
      <button
        type="button"
        className={styles.clusterBtn}
        aria-expanded={open}
        title="Zoom"
        onClick={() => setOpen((v) => !v)}
      >
        {pct}%
      </button>
      {open ? (
        <div
          role="menu"
          style={{
            position: "absolute",
            bottom: "100%",
            left: "50%",
            transform: "translate(-50%, -8px)",
            display: "flex",
            flexDirection: "column",
            minWidth: 140,
            padding: 6,
            background: "var(--ui)",
            border: "1px solid var(--border)",
            borderRadius: 10,
            zIndex: 12,
          }}
        >
          {[50, 100, 150, 200].map((n) => (
            <button
              key={n}
              type="button"
              className={styles.clusterBtn}
              onClick={() => {
                const view = getViewportSize();
                zoomAt(view.width / 2, view.height / 2, n / 100);
                markPaperDirty();
                setOpen(false);
              }}
            >
              {n}%
            </button>
          ))}
          <button type="button" className={styles.clusterBtn} onClick={fit}>
            Fit
          </button>
          {compact ? null : (
            <button
              type="button"
              className={styles.clusterBtn}
              onClick={() => {
                zoomToSelection();
                setOpen(false);
              }}
            >
              Selection
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}
