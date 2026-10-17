import { applyRedo, applyUndo } from "../../engine/commands";
import type { Ref } from "react";
import { canRedo, canUndo } from "../../engine/history";
import { isDocDirty, saveDocumentFile } from "../../engine/persist";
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
        <MoreMenu chrome={chrome} compact={compact} />
      </div>
    </div>
  );
}
