import { GROUP_ORDER, type GroupId } from "../../engine/stamps";

export const ARCH_COLLAPSED_KEY = "ic-arch-collapsed";

const GROUP_IDS = new Set<string>(GROUP_ORDER);

export function parseCollapsed(raw: string | null): GroupId[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is GroupId => typeof id === "string" && GROUP_IDS.has(id));
  } catch {
    return [];
  }
}

export function readCollapsedGroups(): GroupId[] {
  try {
    return parseCollapsed(globalThis.localStorage?.getItem(ARCH_COLLAPSED_KEY) ?? null);
  } catch {
    return [];
  }
}

export function writeCollapsedGroups(ids: readonly GroupId[]): void {
  try {
    globalThis.localStorage?.setItem(ARCH_COLLAPSED_KEY, JSON.stringify(ids));
  } catch {
    /* ignore */
  }
}

export function toggleCollapsed(ids: readonly GroupId[], id: GroupId): GroupId[] {
  return ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
}

export function expandGroup(ids: readonly GroupId[], id: GroupId): GroupId[] {
  return ids.includes(id) ? ids.filter((item) => item !== id) : [...ids];
}

export function chipScrollBehavior(reduceMotion: boolean): ScrollBehavior {
  return reduceMotion ? "auto" : "smooth";
}
