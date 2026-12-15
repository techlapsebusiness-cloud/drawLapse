import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Tool } from "../../engine/types";
import { SelectModeIcon, ToolIcon } from "../icons";
import { useUI } from "../store";
import { toolShortcut, toolTitle } from "../../shortcuts";
import { CHIP_TOOLS } from "./tools";
import type { Chrome } from "./useChrome";
import styles from "./chrome.module.css";

/** Compact slot 3: the chip reads out whatever tool is active, and its grid holds every tool. */
export const ACTIVE_GRID_TOOLS: readonly Tool[] = ["pen", "eraser", ...CHIP_TOOLS];

export function ToolChip({
  chrome,
  onPick,
  active = false,
}: {
  chrome: Chrome;
  onPick: (id: Tool) => void;
  active?: boolean;
}) {
  const tool = useUI((s) => s.tool);
  const toolLocked = useUI((s) => s.toolLocked);
  const lastOtherTool = useUI((s) => s.lastOtherTool);
  const selectMode = useUI((s) => s.selectMode);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const penOrEraser = tool === "pen" || tool === "eraser";
  const shown = penOrEraser && !active ? lastOtherTool : tool;
  const pressed = active || !penOrEraser;
  const gridTools = active ? ACTIVE_GRID_TOOLS : CHIP_TOOLS;

  useEffect(() => {
    const onPointer = (event: PointerEvent): void => {
      if (!(event.target instanceof Node)) return;
      if (wrapRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    window.addEventListener("pointerdown", onPointer);
    return () => window.removeEventListener("pointerdown", onPointer);
  }, []);

  const pick = (id: Tool): void => {
    onPick(id);
    setOpen(false);
  };

  const onGridKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    const buttons = [...event.currentTarget.querySelectorAll("button")];
    const current = document.activeElement instanceof HTMLButtonElement ? buttons.indexOf(document.activeElement) : 0;
    const cols = 4;
    let next = current;
    if (event.key === "ArrowRight") next = Math.min(buttons.length - 1, current + 1);
    else if (event.key === "ArrowLeft") next = Math.max(0, current - 1);
    else if (event.key === "ArrowDown") next = Math.min(buttons.length - 1, current + cols);
    else if (event.key === "ArrowUp") next = Math.max(0, current - cols);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = buttons.length - 1;
    else if (event.key === "Escape") {
      setOpen(false);
      return;
    } else return;
    event.preventDefault();
    buttons[next]?.focus();
  };

  return (
    <div className={styles.fly} ref={wrapRef}>
      <button
        type="button"
        className={styles.chip}
        aria-label={shown === "select" ? "Select tools" : toolTitle(shown)}
        aria-pressed={pressed}
        aria-expanded={open}
        title={shown === "select" ? "Select tools" : toolTitle(shown)}
        onClick={() => setOpen((value) => !value)}
      >
        {shown === "select" ? <SelectModeIcon mode={selectMode} /> : <ToolIcon id={shown} />}
        <span className={styles.caret} aria-hidden="true">
          ▾
        </span>
      </button>
      {open ? (
        <div className={styles.grid} role="listbox" aria-label="Tools" onKeyDown={onGridKey}>
          {gridTools.map((id) => (
            <button
              key={id}
              type="button"
              className={styles.btn}
              role="option"
              aria-label={toolTitle(id)}
              aria-pressed={tool === id}
              title={toolTitle(id)}
              onClick={() => pick(id)}
              onDoubleClick={() => {
                useUI.getState().setTool(id);
                useUI.getState().lockTool();
                setOpen(false);
              }}
            >
              {id === "select" ? <SelectModeIcon mode={selectMode} /> : <ToolIcon id={id} />}
              {toolLocked && tool === id ? <span className={styles.lockBadge}>LOCK</span> : null}
              {chrome.showKeys && toolShortcut(id)?.badge ? <span className={styles.key}>{toolShortcut(id)?.badge}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
