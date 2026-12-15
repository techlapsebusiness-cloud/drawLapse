/**
 * The panel shows exactly one context. The union makes a second simultaneous
 * context unrepresentable; every transition goes through `panelReducer`.
 */
export type PanelContext = { kind: "none" } | { kind: "properties"; itemId: string };

export type PanelEvent = { type: "select"; itemId: string } | { type: "clear" } | { type: "removed"; itemIds: readonly string[] };

export const PANEL_NONE: PanelContext = { kind: "none" };

export function panelReducer(state: PanelContext, event: PanelEvent): PanelContext {
  switch (event.type) {
    case "select":
      return { kind: "properties", itemId: event.itemId };
    case "clear":
      return PANEL_NONE;
    case "removed":
      return state.kind === "properties" && event.itemIds.includes(state.itemId) ? PANEL_NONE : state;
  }
}
