/** Free keeps this many canvases editable. Soft-deleted canvases do not count. */
export const FREE_LIMIT = 2;

export type QuotaRow = { id: string; updatedAt: number; deletedAt: number | null };

/** Live canvases, newest first. */
export function liveRows<T extends QuotaRow>(rows: readonly T[]): T[] {
  return rows.filter((row) => row.deletedAt === null).sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * The canvases that stay editable. Pro keeps every live canvas.
 * Free keeps the FREE_LIMIT most recently modified.
 */
export function editableIds(rows: readonly QuotaRow[], pro: boolean): Set<string> {
  const live = liveRows(rows);
  if (pro) return new Set(live.map((row) => row.id));
  return new Set(live.slice(0, FREE_LIMIT).map((row) => row.id));
}

export function isReadOnly(id: string, rows: readonly QuotaRow[], pro: boolean): boolean {
  return !editableIds(rows, pro).has(id);
}

/** The least recently modified canvas that is currently editable. */
export function leastRecentEditable(rows: readonly QuotaRow[], pro: boolean): string | null {
  const live = liveRows(rows);
  const editable = live.filter((row) => editableIds(rows, pro).has(row.id));
  return editable.length === 0 ? null : editable[editable.length - 1]!.id;
}

export function atFreeLimit(rows: readonly QuotaRow[], pro: boolean): boolean {
  return !pro && liveRows(rows).length >= FREE_LIMIT;
}

export function quotaLabel(used: number, pro: boolean): string {
  if (pro) return `${used} ${used === 1 ? "canvas" : "canvases"}`;
  return `${used} of ${FREE_LIMIT} canvases used`;
}
