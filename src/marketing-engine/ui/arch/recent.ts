import { ARCH_REGISTRY } from "../../engine/stamps";
import type { StampKind } from "../../engine/types";

export const ARCH_RECENT_KEY = "ic-arch-recent";
const MAX_RECENT = 8;
let epoch = 0;
const listeners = new Set<() => void>();

export function subscribeRecent(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function recentEpoch(): number {
  return epoch;
}

function known(id: string): id is StampKind {
  return ARCH_REGISTRY.some((stamp) => stamp.id === id);
}

export function readRecent(): StampKind[] {
  try {
    const raw = localStorage.getItem(ARCH_RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is StampKind => typeof id === "string" && known(id)).slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

export function noteRecent(id: StampKind): void {
  const next = [id, ...readRecent().filter((existing) => existing !== id)].slice(0, MAX_RECENT);
  try {
    localStorage.setItem(ARCH_RECENT_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  epoch += 1;
  for (const listener of listeners) listener();
}
