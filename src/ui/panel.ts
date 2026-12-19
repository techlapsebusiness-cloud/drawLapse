import type { Kind } from "../canvas/scene";

/**
 * The panel shows exactly one context. The union makes a second simultaneous
 * context unrepresentable; every transition goes through `panelReducer`.
 */
export type PanelContext = { kind: "none" } | { kind: "properties"; itemId: string } | { kind: "library"; group: Kind };

export type PanelEvent =
  | { type: "select"; itemId: string }
  | { type: "clear" }
  | { type: "removed"; itemIds: readonly string[] }
  | { type: "library"; group: Kind }
  /** A node was selected, or the stroke selection cleared. Properties close; a library stays. */
  | { type: "stroke" };

export const PANEL_NONE: PanelContext = { kind: "none" };

export function panelReducer(state: PanelContext, event: PanelEvent): PanelContext {
  switch (event.type) {
    case "select":
      return { kind: "properties", itemId: event.itemId };
    case "clear":
      return PANEL_NONE;
    case "removed":
      return state.kind === "properties" && event.itemIds.includes(state.itemId) ? PANEL_NONE : state;
    case "library":
      return state.kind === "library" && state.group === event.group ? PANEL_NONE : { kind: "library", group: event.group };
    case "stroke":
      return state.kind === "properties" ? PANEL_NONE : state;
  }
}
