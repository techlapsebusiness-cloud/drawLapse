let readOnly = false;
const listeners = new Set<() => void>();

export function setReadOnly(next: boolean): void {
  if (readOnly === next) return;
  readOnly = next;
  for (const listener of listeners) listener();
}

export function isReadOnlyCanvas(): boolean {
  return readOnly;
}

export function subscribeReadOnly(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
