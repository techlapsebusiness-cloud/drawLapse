import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ChangeEvent, type KeyboardEvent } from "react";
import { applyRedo, applyUndo } from "../engine/commands";
import { canRedo, canUndo, getHistoryEpoch, subscribeHistory } from "../engine/history";
import { readImageFile } from "../engine/images";
import { focusWorld, searchText } from "../engine/layout";
import {
  getDocName,
  getPersistEpoch,
  isDocDirty,
  openDocumentFile,
  saveDocumentFile,
  subscribePersist,
} from "../engine/persist";
import { getSelectionEpoch, subscribeSelection } from "../engine/scene";
import { setSelection } from "../engine/selection";
import type { Tool } from "../engine/types";
import { getToolHint, modKey, selectToolTitle, toolShortcut, toolTitle } from "../shortcuts";
import { ArchDock } from "./ArchDock";
import { useChromeLayout } from "./chromeLayout";
import { LassoIcon, MoreIcon, PlayIcon, RedoIcon, SelectModeIcon, ToolIcon, ToolsIcon, UndoIcon } from "./icons";
import { SelectionBar } from "./SelectionBar";
import { ShortcutsModal } from "./ShortcutsModal";
import { isShapeGroupTool, SHAPE_GROUP, useUI } from "./store";
import styles from "./Toolbar.module.css";

const LEAD_TOOLS: Tool[] = ["hand", "select", "pen", "text", "eraser"];
const TAIL_TOOLS: Tool[] = ["arrow", "image"];
const GRID_TOOLS: Tool[] = [...LEAD_TOOLS, ...SHAPE_GROUP, ...TAIL_TOOLS, "laser"];

export function Toolbar() {
  const layout = useChromeLayout();
  const tool = useUI((s) => s.tool);
  const selectMode = useUI((s) => s.selectMode);
  const toolFlyout = useUI((s) => s.toolFlyout);
  const lastShapeTool = useUI((s) => s.lastShapeTool);
  const livePlaying = useUI((s) => s.livePlaying);
  const exportOpen = useUI((s) => s.exportOpen);
  const searchOpen = useUI((s) => s.searchOpen);
  const helpOpen = useUI((s) => s.helpOpen);
  const pickImageNonce = useUI((s) => s.pickImageNonce);
  const drawMode = useUI((s) => s.drawMode);
  const setTool = useUI((s) => s.setTool);
  const setDrawMode = useUI((s) => s.setDrawMode);
  const setSelectMode = useUI((s) => s.setSelectMode);
  const setToolFlyout = useUI((s) => s.setToolFlyout);
  const setLivePlaying = useUI((s) => s.setLivePlaying);
  const setExportOpen = useUI((s) => s.setExportOpen);
  const setSearchOpen = useUI((s) => s.setSearchOpen);
  const setHelpOpen = useUI((s) => s.setHelpOpen);
  const setPendingImage = useUI((s) => s.setPendingImage);
  const requestPickImage = useUI((s) => s.requestPickImage);
  useSyncExternalStore(subscribeHistory, getHistoryEpoch, getHistoryEpoch);
  useSyncExternalStore(subscribePersist, getPersistEpoch, getPersistEpoch);
  useSyncExternalStore(subscribeSelection, getSelectionEpoch, getSelectionEpoch);
  const undoEnabled = canUndo();
  const redoEnabled = canRedo();
  const mod = modKey();
  const [query, setQuery] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [exportMenu, setExportMenu] = useState(false);
  const [toolGrid, setToolGrid] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const shapeWrapRef = useRef<HTMLDivElement>(null);
  const selectWrapRef = useRef<HTMLDivElement>(null);
  const moreWrapRef = useRef<HTMLDivElement>(null);
  const exportWrapRef = useRef<HTMLDivElement>(null);
  const gridWrapRef = useRef<HTMLDivElement>(null);
  const stackRef = useRef<HTMLDivElement>(null);
  const openedGridForShapes = useRef(false);
  const prevToolRef = useRef(tool);

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    if (pickImageNonce === 0) return;
    fileRef.current?.click();
  }, [pickImageNonce]);

  const dockHasFlyouts = layout.width !== "compact" && layout.width !== "medium";

  useEffect(() => {
    if (dockHasFlyouts) return;
    if (toolFlyout === "shapes") {
      openedGridForShapes.current = true;
      setToolGrid(true);
      return;
    }
    if (openedGridForShapes.current) {
      openedGridForShapes.current = false;
      setToolGrid(false);
    }
  }, [toolFlyout, dockHasFlyouts]);

  useEffect(() => {
    const prev = prevToolRef.current;
    prevToolRef.current = tool;
    if (dockHasFlyouts) return;
    if (tool === "select" && prev !== "select" && toolFlyout !== "shapes") {
      setToolFlyout("select");
    }
  }, [tool, dockHasFlyouts, toolFlyout, setToolFlyout]);

  useEffect(() => {
    const onPointer = (event: PointerEvent): void => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (shapeWrapRef.current?.contains(target)) return;
      if (selectWrapRef.current?.contains(target)) return;
      if (moreWrapRef.current?.contains(target)) return;
      if (exportWrapRef.current?.contains(target)) return;
      if (gridWrapRef.current?.contains(target)) return;
      setToolFlyout(null);
      setMoreOpen(false);
      setExportMenu(false);
      if (!stackRef.current?.contains(target)) setToolGrid(false);
    };
    window.addEventListener("pointerdown", onPointer);
    return () => window.removeEventListener("pointerdown", onPointer);
  }, [setToolFlyout]);

  useLayoutEffect(() => {
    const stack = stackRef.current;
    if (!stack) return;
    const apply = (): void => {
      const box = stack.getBoundingClientRect();
      const bottom = Math.max(72, window.innerHeight - box.top + 12);
      const motion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      document.documentElement.style.setProperty("--chrome-bottom", `${Math.round(bottom)}px`);
      document.documentElement.style.setProperty("--chrome-bottom-motion", motion ? "0ms" : "150ms");
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(stack);
    window.addEventListener("resize", apply);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", apply);
    };
  }, [searchOpen, toolGrid, drawMode]);

  const shapeActive = isShapeGroupTool(tool);
  const aboveDock: "search" | "hint" = searchOpen ? "search" : "hint";

  const runSearch = (): void => {
    const hits = searchText(query);
    const hit = hits[0];
    if (!hit) return;
    setSelection([hit.id]);
    focusWorld(hit.x, hit.y);
  };

  const onPickFile = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const pending = await readImageFile(file);
    if (!pending) return;
    setPendingImage(pending);
    setTool("image");
  };

  const hintText =
    layout.anyPointerCoarse && (tool === "hand" || tool === "select")
      ? `${getToolHint(tool, selectMode)} · Two fingers undo · three fingers redo`
      : getToolHint(tool, selectMode);

  const pickTool = (id: Tool): void => {
    if (id === "image") requestPickImage();
    else setTool(tool === id && id === "text" ? "select" : id);
    setToolGrid(false);
    setToolFlyout(null);
  };

  const pickSelectMode = (mode: "box" | "lasso"): void => {
    setSelectMode(mode);
    setTool("select");
    setToolFlyout(null);
    setToolGrid(false);
  };

  const openExport = (tab: "page" | "video"): void => {
    setMoreOpen(false);
    setExportMenu(false);
    setExportOpen(true, tab);
  };

  const moreItems = (
    <div className={styles.menu} role="menu" aria-label="File and canvas">
      {layout.width === "compact" ? (
        <button
          type="button"
          className={styles.menuItem}
          disabled={!redoEnabled}
          onClick={() => {
            setMoreOpen(false);
            applyRedo();
          }}
        >
          Redo
        </button>
      ) : null}
      {!layout.inlineCluster ? (
        <>
          <button
            type="button"
            className={styles.menuItem}
            onClick={() => {
              setMoreOpen(false);
              void saveDocumentFile();
            }}
          >
            Save{isDocDirty() ? " •" : ""}
          </button>
          <button
            type="button"
            className={styles.menuItem}
            onClick={() => {
              setMoreOpen(false);
              void openDocumentFile();
            }}
          >
            Open
          </button>
          <button
            type="button"
            className={styles.menuItem}
            aria-pressed={searchOpen}
            onClick={() => {
              setMoreOpen(false);
              setSearchOpen(!searchOpen);
            }}
          >
            Search · {getDocName()}
          </button>
          <button
            type="button"
            className={styles.menuItem}
            aria-pressed={exportOpen}
            onClick={() => openExport("page")}
          >
            Export & print
          </button>
        </>
      ) : (
        <button
          type="button"
          className={styles.menuItem}
          onClick={() => {
            setMoreOpen(false);
            void openDocumentFile();
          }}
        >
          Open
        </button>
      )}
      <button type="button" className={styles.menuItem} onClick={() => openExport("video")}>
        Export video
      </button>
      <button
        type="button"
        className={styles.menuItem}
        aria-pressed={helpOpen}
        onClick={() => {
          setMoreOpen(false);
          setHelpOpen(!helpOpen);
        }}
      >
        Shortcuts
      </button>
      <button
        type="button"
        className={styles.menuItem}
        aria-pressed={tool === "laser"}
        onClick={() => {
          setMoreOpen(false);
          setTool(tool === "laser" ? "select" : "laser");
        }}
      >
        Laser pointer · K
      </button>
    </div>
  );

  const playBtn = (
    <button
      type="button"
      className={`${styles.btn} ${styles.playBtn}`}
      aria-label={livePlaying ? "Pause live diagram" : "Play live diagram"}
      aria-pressed={livePlaying}
      title={livePlaying ? "Pause live diagram" : "Play live diagram"}
      onClick={() => setLivePlaying(!livePlaying)}
    >
      <PlayIcon playing={livePlaying} />
    </button>
  );

  const moreBtn = (
    <div className={styles.flyHost} ref={moreWrapRef}>
      <button
        type="button"
        className={styles.btn}
        aria-label="More"
        aria-expanded={moreOpen}
        title="File and canvas"
        onClick={() => {
          setMoreOpen((open) => !open);
          setToolFlyout(null);
          setExportMenu(false);
        }}
      >
        <MoreIcon />
      </button>
      {moreOpen ? moreItems : null}
    </div>
  );

  const compactBar = (
    <div className={`${styles.bar} ${styles.compactBar}`} role="toolbar" aria-label="Canvas tools">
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
      {playBtn}
      <button
        type="button"
        className={styles.btn}
        aria-label={tool === "select" ? selectToolTitle(selectMode) : toolTitle(tool)}
        aria-expanded={toolGrid}
        title={tool === "select" ? selectToolTitle(selectMode) : toolTitle(tool)}
        onClick={() => setToolGrid((open) => !open)}
      >
        {tool === "select" ? <SelectModeIcon mode={selectMode} /> : <ToolIcon id={tool} />}
      </button>
      <button
        type="button"
        className={styles.btn}
        aria-label="Tools"
        aria-expanded={toolGrid}
        title="Tools"
        onClick={() => setToolGrid(true)}
      >
        <ToolsIcon />
      </button>
      {moreBtn}
    </div>
  );

  const mediumBar = (
    <div className={`${styles.bar} ${styles.compactBar}`} role="toolbar" aria-label="Canvas tools">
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
      {playBtn}
      <button
        type="button"
        className={styles.btn}
        aria-label={tool === "select" ? selectToolTitle(selectMode) : toolTitle(tool)}
        aria-expanded={toolGrid}
        title={tool === "select" ? selectToolTitle(selectMode) : toolTitle(tool)}
        onClick={() => setToolGrid((open) => !open)}
      >
        {tool === "select" ? <SelectModeIcon mode={selectMode} /> : <ToolIcon id={tool} />}
      </button>
      <button
        type="button"
        className={styles.btn}
        aria-label="Tools"
        aria-expanded={toolGrid}
        title="Tools"
        onClick={() => setToolGrid(true)}
      >
        <ToolsIcon />
      </button>
      <button
        type="button"
        className={styles.btn}
        aria-label={toolTitle("arrow")}
        aria-pressed={tool === "arrow"}
        title={toolTitle("arrow")}
        onClick={() => pickTool("arrow")}
      >
        <ToolIcon id="arrow" />
      </button>
      <button
        type="button"
        className={styles.btn}
        aria-label={toolTitle("image")}
        aria-pressed={tool === "image"}
        title={toolTitle("image")}
        onClick={() => pickTool("image")}
      >
        <ToolIcon id="image" />
      </button>
      {moreBtn}
    </div>
  );

  const fullBar = (
    <div className={styles.bar} role="toolbar" aria-label="Canvas tools">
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
      {playBtn}
      <span className={styles.divider} aria-hidden="true" />
      {LEAD_TOOLS.map((id) =>
        id === "select" ? (
          <div className={styles.flyHost} ref={selectWrapRef} key="select">
            <button
              type="button"
              className={styles.btn}
              aria-label={selectToolTitle(selectMode)}
              aria-pressed={tool === "select"}
              aria-expanded={toolFlyout === "select"}
              title={selectToolTitle(selectMode)}
              onClick={() => {
                if (tool !== "select") setTool("select");
                setToolFlyout(toolFlyout === "select" ? null : "select");
                setMoreOpen(false);
              }}
            >
              <SelectModeIcon mode={selectMode} />
              {layout.showKeys ? (
                <span className={styles.key}>{selectMode === "lasso" ? "L" : "V"}</span>
              ) : null}
            </button>
            {toolFlyout === "select" ? (
              <div className={styles.flyout} role="menu" aria-label="Select mode">
                <button
                  type="button"
                  className={styles.btn}
                  aria-label="Box select"
                  aria-pressed={selectMode === "box"}
                  title="Box select — V"
                  onClick={() => pickSelectMode("box")}
                >
                  <ToolIcon id="select" />
                  <span className={styles.key}>V</span>
                </button>
                <button
                  type="button"
                  className={styles.btn}
                  aria-label="Lasso select"
                  aria-pressed={selectMode === "lasso"}
                  title="Lasso select — L"
                  onClick={() => pickSelectMode("lasso")}
                >
                  <LassoIcon />
                  <span className={styles.key}>L</span>
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <button
            key={id}
            type="button"
            className={styles.btn}
            aria-label={toolTitle(id)}
            aria-pressed={tool === id}
            title={toolTitle(id)}
            onClick={() => pickTool(id)}
          >
            <ToolIcon id={id} />
            {layout.showKeys ? <span className={styles.key}>{toolShortcut(id)?.badge}</span> : null}
          </button>
        ),
      )}
      <div className={styles.flyHost} ref={shapeWrapRef}>
        <button
          type="button"
          className={styles.btn}
          aria-label="Shapes"
          aria-pressed={shapeActive}
          aria-expanded={toolFlyout === "shapes"}
          title="Shapes — S"
          onClick={() => {
            if (!shapeActive) setTool(lastShapeTool);
            setToolFlyout(toolFlyout === "shapes" ? null : "shapes");
            setMoreOpen(false);
          }}
        >
          <ToolIcon id={shapeActive ? tool : lastShapeTool} />
          {layout.showKeys ? <span className={styles.key}>S</span> : null}
        </button>
        {toolFlyout === "shapes" ? (
          <div className={styles.flyout} role="menu" aria-label="Shapes">
            {SHAPE_GROUP.map((id) => (
              <button
                key={id}
                type="button"
                className={styles.btn}
                aria-label={toolTitle(id)}
                aria-pressed={tool === id}
                title={toolTitle(id)}
                onClick={() => pickTool(id)}
              >
                <ToolIcon id={id} />
                {toolShortcut(id)?.badge ? <span className={styles.key}>{toolShortcut(id)?.badge}</span> : null}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {TAIL_TOOLS.map((id) => (
        <button
          key={id}
          type="button"
          className={styles.btn}
          aria-label={toolTitle(id)}
          aria-pressed={tool === id}
          title={id === "image" ? `${toolTitle(id)} · ${getToolHint("image")}` : toolTitle(id)}
          onClick={() => pickTool(id)}
        >
          <ToolIcon id={id} />
          {layout.showKeys ? <span className={styles.key}>{toolShortcut(id)?.badge}</span> : null}
        </button>
      ))}
      <span className={styles.divider} aria-hidden="true" />
      {layout.inlineCluster ? (
        <>
          <button
            type="button"
            className={styles.clusterBtn}
            onClick={() => void saveDocumentFile()}
          >
            Save{isDocDirty() ? " •" : ""}
          </button>
          <div className={styles.flyHost} ref={exportWrapRef}>
            <div className={styles.split}>
              <button type="button" className={styles.clusterBtn} onClick={() => openExport("page")}>
                Export
              </button>
              <button
                type="button"
                className={styles.caretBtn}
                aria-label="Export options"
                aria-expanded={exportMenu}
                onClick={() => setExportMenu((open) => !open)}
              >
                ▾
              </button>
            </div>
            {exportMenu ? (
              <div className={styles.menu} role="menu" aria-label="Export">
                <button type="button" className={styles.menuItem} onClick={() => openExport("page")}>
                  Export & print
                </button>
                <button type="button" className={styles.menuItem} onClick={() => openExport("video")}>
                  Export video
                </button>
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className={styles.clusterBtn}
            aria-pressed={searchOpen}
            onClick={() => setSearchOpen(!searchOpen)}
          >
            Search
          </button>
          <span className={styles.divider} aria-hidden="true" />
        </>
      ) : null}
      {moreBtn}
    </div>
  );

  const dock = layout.width === "compact" ? compactBar : layout.width === "medium" ? mediumBar : fullBar;

  const toolGridEl = toolGrid ? (
    <div
      ref={gridWrapRef}
      className={styles.toolGrid}
      role="listbox"
      aria-label="Tools"
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
        const buttons = [...event.currentTarget.querySelectorAll("button")];
        const current = document.activeElement instanceof HTMLButtonElement ? buttons.indexOf(document.activeElement) : 0;
        const cols = layout.width === "compact" || layout.width === "medium" ? 5 : 6;
        let next = current;
        if (event.key === "ArrowRight") next = Math.min(buttons.length - 1, current + 1);
        else if (event.key === "ArrowLeft") next = Math.max(0, current - 1);
        else if (event.key === "ArrowDown") next = Math.min(buttons.length - 1, current + cols);
        else if (event.key === "ArrowUp") next = Math.max(0, current - cols);
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = buttons.length - 1;
        else return;
        event.preventDefault();
        buttons[next]?.focus();
      }}
    >
      {GRID_TOOLS.map((id) => (
        <button
          key={id}
          type="button"
          className={styles.btn}
          aria-label={id === "select" ? selectToolTitle(selectMode) : toolTitle(id)}
          aria-pressed={tool === id}
          title={id === "select" ? selectToolTitle(selectMode) : toolTitle(id)}
          onClick={() => pickTool(id)}
        >
          {id === "select" ? <SelectModeIcon mode={selectMode} /> : <ToolIcon id={id} />}
        </button>
      ))}
    </div>
  ) : null;

  return (
    <div
      className={styles.ui}
      data-width={layout.width}
      data-pointer={layout.pointer}
      data-short={layout.shortHeight ? "true" : "false"}
    >
      <input
        ref={fileRef}
        className={styles.file}
        type="file"
        accept="image/*"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(event) => void onPickFile(event)}
      />
      <SelectionBar />

      <button
        type="button"
        className={styles.archSwitch}
        role="switch"
        aria-checked={drawMode === "arch"}
        aria-label="Arch mode"
        title={drawMode === "arch" ? "Arch mode on" : "Arch mode off"}
        onClick={() => {
          const next = drawMode === "arch" ? "sketch" : "arch";
          setDrawMode(next);
          if (next === "arch") setTool("select");
        }}
      >
        <span className={styles.archSwitchLabel}>Arch mode</span>
        <span className={styles.archSwitchTrack} aria-hidden="true">
          <span className={styles.archSwitchThumb} />
        </span>
      </button>

      <div className={styles.bottomStack} ref={stackRef}>
        {drawMode === "arch" ? <ArchDock /> : null}
        <div className={styles.dock}>
          {toolGridEl}
          {aboveDock === "search" ? (
            <form
              className={styles.search}
              onSubmit={(event) => {
                event.preventDefault();
                runSearch();
              }}
            >
              <input
                ref={searchRef}
                className={styles.searchInput}
                type="search"
                placeholder="Find label or note"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label="Search canvas text"
              />
              <button type="submit" className={styles.segBtn}>
                Find
              </button>
            </form>
          ) : (
            <p className={styles.hint}>{hintText}</p>
          )}
          {dock}
        </div>
      </div>
      <ShortcutsModal />
    </div>
  );
}
