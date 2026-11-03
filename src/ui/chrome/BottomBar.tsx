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
import { PlayIcon, RedoIcon, ToolIcon, UndoIcon } from "../icons";
import { useUI } from "../store";
import { InkChip } from "./InkChip";
import { MoreMenu } from "./MoreMenu";
import { ToolChip } from "./ToolChip";
import type { Chrome } from "./useChrome";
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
  const livePlaying = useUI((s) => s.livePlaying);
  const setLivePlaying = useUI((s) => s.setLivePlaying);
  const setExportOpen = useUI((s) => s.setExportOpen);
  const searchOpen = useUI((s) => s.searchOpen);
  const setSearchOpen = useUI((s) => s.setSearchOpen);
  const undoEnabled = canUndo();
  const redoEnabled = canRedo();
  const mod = modKey();
  const compact = chrome.compact;
  const offset = chrome.creaseOffset;
  useSyncExternalStore(subscribePersist, getPersistEpoch, getPersistEpoch);
  useSyncExternalStore(subscribeCamera, getCameraEpoch, getCameraEpoch);
  const persistError = getPersistError();
  const persistWarning = getPersistWarning();
  const setCommandOpen = useUI((s) => s.setCommandOpen);
  const stepsOpen = useUI((s) => s.stepsOpen);
  const setStepsOpen = useUI((s) => s.setStepsOpen);

  return (
    <div
      className={styles.bar}
      data-mode={chrome.barMode}
      data-pointer={chrome.pointer}
      ref={barRef}
      role="toolbar"
      aria-label="Canvas tools"
    >
      <div className={styles.cluster} style={offset ? { transform: `translateX(${offset}px)` } : undefined}>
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
        {compact ? null : (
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
        )}
        <span className={styles.divider} aria-hidden="true" />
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
        <span className={styles.divider} aria-hidden="true" />
        <button
          type="button"
          className={styles.btn}
          aria-label={toolTitle("pen")}
          aria-pressed={tool === "pen"}
          title={toolTitle("pen")}
          onClick={() => onPickTool("pen")}
        >
          <ToolIcon id="pen" />
        </button>
        <button
          type="button"
          className={styles.btn}
          aria-label={toolTitle("eraser")}
          aria-pressed={tool === "eraser"}
          title={toolTitle("eraser")}
          onClick={() => onPickTool("eraser")}
        >
          <ToolIcon id="eraser" />
        </button>
        <ToolChip chrome={chrome} onPick={onPickTool} />
        <InkChip />
        {chrome.inlineCluster ? (
          <>
            <span className={styles.divider} aria-hidden="true" />
            <button type="button" className={styles.clusterBtn} onClick={() => void saveDocumentFile()}>
              Save{isDocDirty() ? " •" : ""}
            </button>
            <button type="button" className={styles.clusterBtn} onClick={() => setExportOpen(true, "page")}>
              Export
            </button>
            <button type="button" className={styles.clusterBtn} onClick={() => setExportOpen(true, "video")}>
              Export video
            </button>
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
        <span className={styles.divider} aria-hidden="true" />
        <ZoomChip compact={compact} />
        {compact ? null : (
          <button
            type="button"
            className={styles.clusterBtn}
            aria-pressed={stepsOpen}
            title="Build-up steps"
            onClick={() => setStepsOpen(!stepsOpen)}
          >
            Steps
          </button>
        )}
        {compact ? null : (
          <button type="button" className={styles.clusterBtn} title={`Commands — ${mod}K`} onClick={() => setCommandOpen(true)}>
            ⌘K
          </button>
        )}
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
        <MoreMenu chrome={chrome} compact={compact} />
      </div>
    </div>
  );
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
