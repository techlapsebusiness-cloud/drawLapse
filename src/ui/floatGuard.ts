/**
 * Pointerdown order for a picker opened from the selection toolbar.
 * The picker and the toolbar are checked before the picker is closed, so the
 * trigger can toggle it shut.
 */
let toolbarEl: HTMLElement | null = null;
let pickerEl: HTMLElement | null = null;
let pickerOpen = false;
const listeners = new Set<() => void>();

export function setToolbarEl(el: HTMLElement | null): void {
  toolbarEl = el;
}

export function setPickerEl(el: HTMLElement | null): void {
  pickerEl = el;
}

export function isPickerOpen(): boolean {
  return pickerOpen;
}

export function setPickerOpen(open: boolean): void {
  if (pickerOpen === open) return;
  pickerOpen = open;
  for (const listener of listeners) listener();
}

export function closePicker(): void {
  setPickerOpen(false);
}

export function subscribePicker(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function guardPointerDown(target: EventTarget | null): void {
  if (!target || typeof target !== "object" || !("nodeType" in target)) return;
  const node = target as Node;
  if (pickerEl?.contains(node)) return;
  if (toolbarEl?.contains(node)) return;
  if (pickerOpen) setPickerOpen(false);
}
