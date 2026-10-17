import {
  useChrome,
  chromeBottomPx,
  reducedMotion,
  subscribeChromeBottom,
  getChromeBottomEpoch,
  type Chrome,
} from "./chrome/useChrome";

export type { Chrome as ChromeLayout } from "./chrome/useChrome";
export { chromeBottomPx, reducedMotion, subscribeChromeBottom, getChromeBottomEpoch };

/** @deprecated use useChrome; kept so ArchDock and SelectionBar keep compiling during the split. */
export function useChromeLayout(): Chrome {
  return useChrome();
}
