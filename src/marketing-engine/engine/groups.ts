import { pushOp } from "./history";
import { markPaperDirty, markSelectionChanged, newStrokeId, scene } from "./scene";
import type { SceneItem, Shape, Stroke } from "./types";

/**
 * Grouping is a tag on elements rather than a container in the scene, so z-order,
 * hit testing, and rendering are untouched. `groupIds` runs innermost-first: the last
 * entry is the group a click selects, and nesting appends to the end.
 */
type Groupable = Shape | Stroke;

/** Groups the user has stepped inside, outermost first. Clicks select below these. */
let entered: string[] = [];

export function enteredGroups(): readonly string[] {
  return entered;
}

export function exitGroups(): void {
  entered = [];
}

/** Step inside the group a click landed on so the next click picks a single child. */
export function enterGroupAt(id: string): boolean {
  const item = findGroupable(id);
  const groups = item?.groupIds;
  if (!groups || groups.length === 0) return false;
  const next = selectionGroupOf(item, new Set(entered));
  if (!next) return false;
  // Everything outside the group being entered is also considered entered.
  entered = groups.slice(groups.indexOf(next)).reverse();
  return true;
}

function findGroupable(id: string): Groupable | undefined {
  return scene.shapes.find((s) => s.id === id) ?? scene.strokes.find((s) => s.id === id);
}

function groupables(): Groupable[] {
  return [...scene.shapes, ...scene.strokes];
}

/** The group a click on `item` should select, honouring groups already entered. */
function selectionGroupOf(item: Groupable | undefined, skip: Set<string>): string | null {
  const groups = item?.groupIds;
  if (!groups) return null;
  for (let i = groups.length - 1; i >= 0; i--) {
    const id = groups[i];
    if (id && !skip.has(id)) return id;
  }
  return null;
}

export function outermostGroupOf(id: string): string | null {
  return selectionGroupOf(findGroupable(id), new Set(entered));
}

/**
 * Widen a set of hit ids to whole groups. Connectors carry no group tag, so unknown ids
 * pass through untouched.
 */
export function expandToGroups(ids: Iterable<string>): string[] {
  const skip = new Set(entered);
  const out = new Set<string>();
  const wanted = new Set<string>();
  for (const id of ids) {
    out.add(id);
    const group = selectionGroupOf(findGroupable(id), skip);
    if (group) wanted.add(group);
  }
  if (wanted.size === 0) return [...out];
  for (const item of groupables()) {
    if (item.groupIds?.some((g) => wanted.has(g))) out.add(item.id);
  }
  return [...out];
}

function selectedGroupables(): Groupable[] {
  const ids = new Set(scene.selectedIds);
  return groupables().filter((item) => ids.has(item.id));
}

function asItem(item: Groupable): SceneItem {
  return "points" in item
    ? { bucket: "strokes", value: item }
    : { bucket: "shapes", value: item };
}

function snapshot(items: Groupable[]): SceneItem[] {
  return items.map((item) => asItem(structuredClone(item)));
}

function commit(before: SceneItem[], targets: Groupable[]): void {
  pushOp({ type: "mutate", before, after: snapshot(targets) });
  markSelectionChanged();
  markPaperDirty();
}

/** True when the selection spans at least two things that are not already one group. */
export function canGroup(): boolean {
  const items = selectedGroupables();
  if (items.length < 2) return false;
  const skip = new Set(entered);
  const first = selectionGroupOf(items[0], skip);
  if (!first) return true;
  return items.some((item) => selectionGroupOf(item, skip) !== first);
}

export function canUngroup(): boolean {
  const skip = new Set(entered);
  return selectedGroupables().some((item) => selectionGroupOf(item, skip) !== null);
}

export function groupSelection(): boolean {
  if (!canGroup()) return false;
  const items = selectedGroupables();
  const before = snapshot(items);
  const groupId = newStrokeId();
  for (const item of items) item.groupIds = [...(item.groupIds ?? []), groupId];
  commit(before, items);
  return true;
}

export function ungroupSelection(): boolean {
  if (!canUngroup()) return false;
  const items = selectedGroupables();
  const before = snapshot(items);
  const skip = new Set(entered);
  for (const item of items) {
    const group = selectionGroupOf(item, skip);
    if (!group || !item.groupIds) continue;
    const next = item.groupIds.filter((g) => g !== group);
    if (next.length > 0) item.groupIds = next;
    else delete item.groupIds;
  }
  commit(before, items);
  return true;
}

/**
 * Rewrite group tags onto fresh ids so a duplicated selection forms its own groups
 * instead of rejoining the originals. Groups only partly covered by `idMap` are dropped,
 * since a copy cannot belong to a group whose other members were not copied.
 */
export function remapGroupIds(item: Groupable, idMap: Map<string, string>): void {
  const groups = item.groupIds;
  if (!groups || groups.length === 0) return;
  const next = groups.map((g) => idMap.get(g)).filter((g): g is string => Boolean(g));
  if (next.length > 0) item.groupIds = next;
  else delete item.groupIds;
}

/** Fresh ids for every group covering `ids`, for use with `remapGroupIds`. */
export function groupIdMap(ids: Set<string>, source: readonly (Shape | Stroke)[] = groupables()): Map<string, string> {
  const counts = new Map<string, number>();
  for (const item of source) {
    if (!ids.has(item.id)) continue;
    for (const g of item.groupIds ?? []) counts.set(g, (counts.get(g) ?? 0) + 1);
  }
  const map = new Map<string, string>();
  for (const [group, n] of counts) {
    if (n >= 2) map.set(group, newStrokeId());
  }
  // #region agent log
  fetch("http://127.0.0.1:7492/ingest/a1c36740-69e3-4ac3-bc50-342eb97292c8",{method:"POST",headers:{"Content-Type":"application/json","X-Debug-Session-Id":"3bf319"},body:JSON.stringify({sessionId:"3bf319",runId:"pre-fix",hypothesisId:"B",location:"groups.ts:groupIdMap",message:"groupIdMap from live scene",data:{wanted:[...ids],sceneIds:groupables().map((item)=>item.id),mapSize:map.size},timestamp:Date.now()})}).catch(()=>{});
  // #endregion
  return map;
}
