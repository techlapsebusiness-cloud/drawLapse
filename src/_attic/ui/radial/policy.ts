import { EXPANDED_MIN } from "../chrome/useChrome";

export type RadialChrome = {
  pointer: "coarse" | "fine";
  width: number;
  spanned: boolean;
};

/** Phone, tablet, fold, or any device with a coarse pointer. Desktop stays on the dock. */
export function canUseRadial(chrome: RadialChrome): boolean {
  return chrome.pointer === "coarse" || chrome.width < EXPANDED_MIN || chrome.spanned;
}

/** Unset preference means on. Only an explicit off in settings restores the bottom bar. */
export function radialIsActive(pref: boolean | null, chrome: RadialChrome): boolean {
  return pref !== false && canUseRadial(chrome);
}
