import assert from "node:assert/strict";
import test from "node:test";
import { AUTOSAVE_MS, BUSY_RETRY_MS, createAutosave, type SaveState } from "./autosave.ts";

function harness(save: () => Promise<void> = async () => {}) {
  const timers = new Map<number, { fn: () => void; ms: number }>();
  let next = 1;
  const states: SaveState[] = [];
  let saves = 0;
  const autosave = createAutosave({
    save: async () => {
      saves++;
      await save();
    },
    onState: (s) => states.push(s),
    setTimer: (fn, ms) => {
      timers.set(next, { fn, ms });
      return next++;
    },
    clearTimer: (h) => timers.delete(h as number),
  });
  const fire = async (): Promise<void> => {
    const pending = [...timers.values()];
    timers.clear();
    for (const t of pending) t.fn();
    await new Promise((r) => setTimeout(r, 0));
  };
  return { autosave, timers, states, fire, saves: () => saves };
}

test("a burst of changes is one save, 800ms after the last one", async () => {
  const h = harness();
  for (let i = 0; i < 25; i++) h.autosave.change();
  assert.equal(h.timers.size, 1);
  assert.equal([...h.timers.values()][0]!.ms, AUTOSAVE_MS);
  assert.equal(AUTOSAVE_MS, 800);
  assert.equal(h.saves(), 0);
  await h.fire();
  assert.equal(h.saves(), 1);
  assert.deepEqual(h.states.slice(-2), ["saving", "saved"]);
});

test("a change during a save queues exactly one more save", async () => {
  let release!: () => void;
  const h = harness(() => new Promise<void>((r) => (release = r)));
  h.autosave.change();
  const pending = [...h.timers.values()];
  h.timers.clear();
  pending[0]!.fn();
  h.autosave.change();
  h.autosave.change();
  h.timers.clear();
  release();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(h.states.at(-1), "unsaved");
  assert.equal(h.timers.size, 1);
});

test("a save that comes due mid-gesture waits until the gesture ends", async () => {
  let busy = true;
  const timers: { fn: () => void; ms: number }[] = [];
  let saves = 0;
  const autosave = createAutosave({
    save: async () => {
      saves++;
    },
    onState: () => {},
    setTimer: (fn, ms) => timers.push({ fn, ms }),
    clearTimer: () => {},
    isBusy: () => busy,
  });
  autosave.change();
  timers.shift()!.fn();
  timers.shift()!.fn();
  assert.equal(saves, 0);
  assert.equal(timers[0]!.ms, BUSY_RETRY_MS);
  busy = false;
  timers.shift()!.fn();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(saves, 1);
});

test("with an idle hook, the save runs only once the hook fires", async () => {
  const timers: (() => void)[] = [];
  const idle: (() => void)[] = [];
  let saves = 0;
  const autosave = createAutosave({
    save: async () => {
      saves++;
    },
    onState: () => {},
    setTimer: (fn) => timers.push(fn),
    clearTimer: () => {},
    whenIdle: (fn) => idle.push(fn),
  });
  autosave.change();
  timers.shift()!();
  assert.equal(saves, 0);
  idle.shift()!();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(saves, 1);
});

test("a failed save reports error", async () => {
  const h = harness(async () => {
    throw new Error("quota");
  });
  h.autosave.change();
  await h.fire();
  assert.equal(h.states.at(-1), "error");
});
