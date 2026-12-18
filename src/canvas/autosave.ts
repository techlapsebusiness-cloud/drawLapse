export const AUTOSAVE_MS = 800;

/** `blocked`: the stored scene is from another version and is not overwritten. */
export type SaveState = "saved" | "saving" | "unsaved" | "error" | "blocked";

type Deps = {
  save: () => Promise<void>;
  onState: (state: SaveState) => void;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
  /** While this is true (a stroke or pan in progress), a due save waits. */
  isBusy?: () => boolean;
  /** Runs `fn` when the main thread is free, e.g. via requestIdleCallback. */
  whenIdle?: (fn: () => void) => void;
};

/** How often a due save rechecks whether the canvas gesture has ended. */
export const BUSY_RETRY_MS = 250;

/**
 * Debounced: one save 800ms after the last change, never during a canvas gesture,
 * and in idle time when the host provides it. Changes during a save queue one more.
 */
export function createAutosave(deps: Deps): { change: () => void; flush: () => Promise<void> } {
  let timer: unknown = null;
  let saving = false;
  let dirty = false;

  const flush = async (): Promise<void> => {
    timer = null;
    if (saving) return;
    saving = true;
    dirty = false;
    deps.onState("saving");
    try {
      await deps.save();
      deps.onState(dirty ? "unsaved" : "saved");
    } catch {
      deps.onState("error");
    } finally {
      saving = false;
      if (dirty) schedule();
    }
  };

  const busy = (): boolean => deps.isBusy?.() ?? false;

  const due = (): void => {
    timer = null;
    if (busy()) {
      timer = deps.setTimer(due, BUSY_RETRY_MS);
      return;
    }
    if (!deps.whenIdle) {
      void flush();
      return;
    }
    deps.whenIdle(() => {
      if (timer !== null) return;
      if (busy()) timer = deps.setTimer(due, BUSY_RETRY_MS);
      else void flush();
    });
  };

  const schedule = (): void => {
    if (timer !== null) deps.clearTimer(timer);
    timer = deps.setTimer(due, AUTOSAVE_MS);
  };

  return {
    change: () => {
      dirty = true;
      deps.onState("unsaved");
      schedule();
    },
    flush,
  };
}
