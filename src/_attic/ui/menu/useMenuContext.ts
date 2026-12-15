import { useSyncExternalStore } from "react";
import { canRedo, getHistoryEpoch, subscribeHistory } from "../../engine/history";
import { selectionCanFocusPath } from "../../engine/pathFocus";
import { getPersistEpoch, isDocDirty, subscribePersist } from "../../engine/persist";
import { getSelectionEpoch, subscribeSelection } from "../../engine/scene";
import { belowExpanded, type Chrome } from "../chrome/useChrome";
import { canUseRadial } from "../radial/useRadial";
import { useUI } from "../store";
import type { MenuContext } from "./moreMenu";

export function useMenuContext(chrome: Chrome): MenuContext {
  useSyncExternalStore(subscribeHistory, getHistoryEpoch, getHistoryEpoch);
  useSyncExternalStore(subscribePersist, getPersistEpoch, getPersistEpoch);
  useSyncExternalStore(subscribeSelection, getSelectionEpoch, getSelectionEpoch);
  const pathFocusOn = useUI((s) => s.pathFocusOn);
  const tool = useUI((s) => s.tool);
  const helpOpen = useUI((s) => s.helpOpen);
  const searchOpen = useUI((s) => s.searchOpen);
  const radialPref = useUI((s) => s.radialPref);
  return {
    dirty: isDocDirty(),
    canFocusPath: selectionCanFocusPath(),
    pathFocusOn,
    tool,
    helpOpen,
    searchOpen,
    radialPref,
    canRadial: canUseRadial(chrome),
    compact: chrome.compact,
    zoomInMore: belowExpanded(chrome.sizeClass),
    redoEnabled: canRedo(),
  };
}

export function toggleRadialPref(): void {
  const ui = useUI.getState();
  ui.setRadialPref(ui.radialPref === false);
  ui.setMoreOpen(false);
}
