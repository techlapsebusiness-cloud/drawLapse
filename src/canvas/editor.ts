import { getScene } from "./doc";
import { commit } from "./history";

/** The inline editor over a node. `field` is the one that starts selected. */
export type NodeEditorSession = {
  kind: "node";
  id: string;
  field: "title" | "detail";
  title: string;
  detail: string;
};

/** The inline editor over a connector label. */
export type EdgeEditorSession = {
  kind: "edge";
  id: string;
  label: string;
};

export type EditorSession = NodeEditorSession | EdgeEditorSession;

let session: EditorSession | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function editorSession(): EditorSession | null {
  return session;
}

export function subscribeEditor(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function openEditor(id: string, field: "title" | "detail"): void {
  const item = getScene().items.find((entry) => entry.id === id);
  if (item?.type !== "node") return;
  session = { kind: "node", id, field, title: item.title, detail: item.detail };
  emit();
}

export function openLabelEditor(id: string): void {
  const item = getScene().items.find((entry) => entry.id === id);
  if (item?.type !== "edge") return;
  session = { kind: "edge", id, label: item.label };
  emit();
}

export function setEditorField(field: "title" | "detail"): void {
  if (!session || session.kind !== "node" || session.field === field) return;
  session = { ...session, field };
  emit();
}

export function setEditorText(key: "title" | "detail", value: string): void {
  if (!session || session.kind !== "node" || session[key] === value) return;
  session = { ...session, [key]: value };
  emit();
}

export function setEditorLabel(value: string): void {
  if (!session || session.kind !== "edge" || session.label === value) return;
  session = { ...session, label: value };
  emit();
}

/** Writes the draft when it differs, as one undo entry, and closes. An empty label is stored empty. */
export function commitEditor(): void {
  const current = session;
  if (!current) return;
  session = null;
  emit();
  const item = getScene().items.find((entry) => entry.id === current.id);
  if (current.kind === "edge") {
    if (item?.type !== "edge") return;
    const label = current.label.trim();
    if (item.label === label) return;
    commit({ kind: "label", id: current.id, from: item.label, to: label });
    return;
  }
  if (item?.type !== "node") return;
  if (item.title === current.title && item.detail === current.detail) return;
  commit({
    kind: "text",
    id: current.id,
    fromTitle: item.title,
    fromDetail: item.detail,
    toTitle: current.title,
    toDetail: current.detail,
  });
}

/** Closes and keeps the text the item had when the editor opened. */
export function revertEditor(): void {
  if (!session) return;
  session = null;
  emit();
}
