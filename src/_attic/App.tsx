import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { fitToContent } from "./engine/camera";
import { bindInput } from "./engine/input";
import { dismissMigrationMessage, migrationMessage, persistAutosave, placeStarterIfNeeded, restoreAutosave } from "./engine/persist";
import { getSelectionEpoch, markPaperDirty, scene, subscribeSelection } from "./engine/scene";
import { startRenderer } from "./engine/render";
import { BootSplash } from "./ui/BootSplash";
import { AccountSheet } from "./ui/AccountSheet";
import { CommandPalette } from "./ui/CommandPalette";
import { ContextMenu } from "./ui/ContextMenu";
import { DocumentsSheet } from "./ui/DocumentsSheet";
import { ExportDialog } from "./ui/ExportDialog";
import { SettingsDialog } from "./ui/SettingsDialog";
import { Minimap } from "./ui/Minimap";
import { ShortcutsModal } from "./ui/ShortcutsModal";
import { StepsPanel } from "./ui/StepsPanel";
import { PortsOverlay } from "./ui/ports/PortsOverlay";
import { Toolbar } from "./ui/Toolbar";
import { useUI } from "./ui/store";
import { PerfHud } from "./dev/PerfHud";
import styles from "./App.module.css";

const SPLASH_HOLD_MS = 2400;
const SPLASH_HOLD_REDUCED_MS = 280;
const SPLASH_FADE_MS = 400;

function splashHoldMs(): number {
  if (typeof window === "undefined") return SPLASH_HOLD_MS;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? SPLASH_HOLD_REDUCED_MS
    : SPLASH_HOLD_MS;
}

function frameStarter(viewport: HTMLElement): void {
  const run = (): void => {
    const { width, height } = viewport.getBoundingClientRect();
    if (width <= 8 || height <= 8) return;
    fitToContent(width, height, 80);
    markPaperDirty();
    void persistAutosave();
  };
  run();
  requestAnimationFrame(run);
}

export default function App() {
  const viewportRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const wetRef = useRef<HTMLCanvasElement>(null);
  const tool = useUI((s) => s.tool);
  const selectMode = useUI((s) => s.selectMode);
  const paperTheme = useUI((s) => s.paperTheme);
  const [splash, setSplash] = useState<"in" | "out" | "gone">("in");
  const starterRef = useRef(false);
  const [migrationNote, setMigrationNote] = useState<string | null>(null);
  useSyncExternalStore(subscribeSelection, getSelectionEpoch, getSelectionEpoch);
  const selected = scene.selectedIds.length;

  useEffect(() => {
    document.documentElement.dataset.paper = paperTheme;
  }, [paperTheme]);

  useEffect(() => {
    const viewport = viewportRef.current;
    const paper = paperRef.current;
    const live = liveRef.current;
    const wet = wetRef.current;
    if (!viewport || !paper || !live || !wet) return;
    let stop: (() => void) | undefined;
    let unbind: (() => void) | undefined;
    let cancelled = false;

    const hold = new Promise<void>((resolve) => {
      window.setTimeout(resolve, splashHoldMs());
    });

    void (async () => {
      let seeded = false;
      try {
        await restoreAutosave();
        seeded = placeStarterIfNeeded();
      } catch {
        /* canvas still boots */
      }
      if (
        cancelled ||
        !viewportRef.current ||
        !paperRef.current ||
        !liveRef.current ||
        !wetRef.current
      ) {
        return;
      }
      setMigrationNote(migrationMessage());
      if (seeded) {
        starterRef.current = true;
        useUI.getState().setLivePlaying(true);
      }
      stop = startRenderer(
        paperRef.current,
        liveRef.current,
        wetRef.current,
        viewportRef.current,
      );
      unbind = bindInput(viewportRef.current);
      if (seeded) frameStarter(viewportRef.current);
      await hold;
      if (!cancelled) setSplash("out");
    })();

    let stopRecorder: (() => void) | undefined;
    if (import.meta.env.DEV) {
      void import("./dev/traceRecorder").then((mod) => {
        if (!cancelled) stopRecorder = mod.bindTraceRecorder();
      });
    }

    return () => {
      cancelled = true;
      unbind?.();
      stop?.();
      stopRecorder?.();
    };
  }, []);

  useEffect(() => {
    if (splash !== "out") return;
    if (starterRef.current && viewportRef.current) frameStarter(viewportRef.current);
    const id = window.setTimeout(() => setSplash("gone"), SPLASH_FADE_MS);
    return () => window.clearTimeout(id);
  }, [splash]);

  return (
    <div className={styles.shell} data-paper={paperTheme}>
      <div
        ref={viewportRef}
        className={styles.viewport}
        data-ic-viewport=""
        data-tool={tool}
        data-select-mode={selectMode}
        role="application"
        aria-label="drawLapse canvas"
        tabIndex={0}
      >
        <canvas ref={paperRef} className={styles.layer} aria-hidden="true" />
        <canvas ref={liveRef} className={`${styles.layer} ${styles.live}`} aria-hidden="true" />
        <canvas ref={wetRef} className={`${styles.layer} ${styles.wet}`} aria-hidden="true" />
        <PortsOverlay />
      </div>
      <div className={styles.liveRegion} aria-live="polite">
        {selected === 0 ? "Nothing selected" : `${selected} selected`}
      </div>
      {migrationNote ? (
        <div className={styles.notice} role="status">
          <p>{migrationNote}</p>
          <button
            type="button"
            onClick={() => {
              dismissMigrationMessage();
              setMigrationNote(null);
            }}
          >
            Dismiss
          </button>
        </div>
      ) : null}
      <Toolbar />
      <ContextMenu />
      <CommandPalette />
      <DocumentsSheet />
      <StepsPanel />
      <Minimap />
      <AccountSheet />
      <ExportDialog />
      <SettingsDialog />
      <ShortcutsModal />
      {import.meta.env.DEV ? <PerfHud /> : null}
      {splash !== "gone" ? <BootSplash leaving={splash === "out"} /> : null}
    </div>
  );
}
