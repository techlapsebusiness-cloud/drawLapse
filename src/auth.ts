const OPEN_KEY = "ic-canvas-open";

export function canvasUnlocked(): boolean {
  try {
    return sessionStorage.getItem(OPEN_KEY) === "1";
  } catch {
    return false;
  }
}

/** Temporary: Continue with Google skips the popup and opens the canvas. */
export function signInWithGoogle(): void {
  sessionStorage.setItem(OPEN_KEY, "1");
}
