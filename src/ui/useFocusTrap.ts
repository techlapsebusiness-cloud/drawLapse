import { useEffect, type RefObject } from "react";

const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

type Focusable = { focus: () => void };
type TrapContainer = Focusable & {
  querySelectorAll: (selector: string) => ArrayLike<unknown>;
  contains: (node: never) => boolean;
};
type TrapDocument = {
  activeElement: unknown;
  addEventListener: (type: "keydown", fn: (event: KeyboardEvent) => void, capture: boolean) => void;
  removeEventListener: (type: "keydown", fn: (event: KeyboardEvent) => void, capture: boolean) => void;
};

/**
 * Focuses the first control in `container`, keeps Tab and Shift+Tab inside it, and returns a
 * release function that hands focus back to whatever had it before.
 */
export function trapFocus(container: TrapContainer, doc: TrapDocument = document as unknown as TrapDocument): () => void {
  const opener = doc.activeElement as Partial<Focusable> | null;
  const items = (): Focusable[] => Array.from(container.querySelectorAll(FOCUSABLE)) as Focusable[];
  const holds = (node: unknown): boolean => container.contains(node as never);
  if (!holds(doc.activeElement)) items()[0]?.focus();

  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== "Tab") return;
    const list = items();
    const first = list[0];
    const last = list[list.length - 1];
    if (!first || !last) {
      event.preventDefault();
      return;
    }
    const active = doc.activeElement;
    const inside = holds(active);
    if (event.shiftKey && (active === first || !inside)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !inside)) {
      event.preventDefault();
      first.focus();
    }
  };

  doc.addEventListener("keydown", onKey, true);
  return () => {
    doc.removeEventListener("keydown", onKey, true);
    if (opener && typeof opener.focus === "function") opener.focus();
  };
}

export function useFocusTrap(ref: RefObject<HTMLElement | null>, active: boolean): void {
  useEffect(() => {
    const node = ref.current;
    if (!active || !node) return;
    return trapFocus(node);
  }, [active, ref]);
}
