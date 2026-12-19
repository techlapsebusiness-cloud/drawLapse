import { getScene } from "./doc";
import { commit } from "./history";
import type { Edge } from "./scene";

/**
 * Connect mode. `from` is the source node, or null while the rail is waiting for the first tap.
 * Null phase means the mode is off.
 */
export type ConnectPhase = { from: string | null };

let phase: ConnectPhase | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function newId(): string {
  if (typeof crypto.randomUUID === "function" && globalThis.isSecureContext) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (n) => n.toString(16).padStart(2, "0")).join("");
}

export function connectPhase(): ConnectPhase | null {
  return phase;
}

export function subscribeConnect(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function cancelConnect(): void {
  if (!phase) return;
  phase = null;
  emit();
}

/** Starts from a node. The same node again cancels. */
export function startConnect(id: string): void {
  if (phase?.from === id) {
    cancelConnect();
    return;
  }
  phase = { from: id };
  emit();
}

/** Rail Connector. A second press cancels. With no source yet, the next node tap becomes the source. */
export function armConnect(): void {
  if (phase) {
    cancelConnect();
    return;
  }
  phase = { from: null };
  emit();
}

/**
 * A tap while the mode is on. A node other than the source gets a connector with both sides automatic.
 * Empty canvas, the source itself, or a missing node cancels.
 */
export function takeConnectTap(nodeId: string | null): "armed" | "linked" | "cancelled" {
  if (!phase) return "cancelled";
  if (!nodeId) {
    cancelConnect();
    return "cancelled";
  }
  const node = getScene().items.find((item) => item.id === nodeId);
  if (node?.type !== "node") {
    cancelConnect();
    return "cancelled";
  }
  if (phase.from === null) {
    phase = { from: nodeId };
    emit();
    return "armed";
  }
  if (phase.from === nodeId) {
    cancelConnect();
    return "cancelled";
  }
  const from = getScene().items.find((item) => item.id === phase!.from);
  if (from?.type !== "node") {
    cancelConnect();
    return "cancelled";
  }
  const edge: Edge = {
    type: "edge",
    id: newId(),
    from: from.id,
    to: node.id,
    fromSide: null,
    toSide: null,
    style: "sync",
    label: "",
  };
  cancelConnect();
  commit({ kind: "add", entries: [{ item: edge, index: getScene().items.length }] });
  return "linked";
}
