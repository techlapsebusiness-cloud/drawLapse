export const AUTOSAVE_MS = 800;

/** `blocked`: the stored scene is from another version and is not overwritten. */
export type SaveState = "saved" | "saving" | "unsaved" | "error" | "blocked";

type Deps = {
  save: () => Promise<void>;
  onState: (state: SaveState) => void;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
};

/** Debounced: one save 800ms after the last change. Changes during a save queue one more. */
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

  const schedule = (): void => {
    if (timer !== null) deps.clearTimer(timer);
    timer = deps.setTimer(() => void flush(), AUTOSAVE_MS);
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
