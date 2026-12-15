import { useEffect, useRef } from "react";
import { MoreIcon } from "../icons";
import { MorePopover } from "../menu/MorePopover";
import { MoreSheet } from "../menu/MoreSheet";
import { useUI } from "../store";
import { radialIsActive } from "../radial/useRadial";
import type { Chrome } from "./useChrome";
import styles from "./chrome.module.css";

export function MoreMenu({ chrome, compact }: { chrome: Chrome; compact: boolean }) {
  const moreOpen = useUI((s) => s.moreOpen);
  const setMoreOpen = useUI((s) => s.setMoreOpen);
  const pref = useUI((s) => s.radialPref);
  const radialOn = radialIsActive(pref, chrome);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreOpen || radialOn) return;
    const onPointer = (event: PointerEvent): void => {
      if (!(event.target instanceof Node)) return;
      if (wrapRef.current?.contains(event.target)) return;
      if (event.target instanceof Element && event.target.closest("[role='menu'][aria-label='File and canvas']")) return;
      setMoreOpen(false);
    };
    window.addEventListener("pointerdown", onPointer);
    return () => window.removeEventListener("pointerdown", onPointer);
  }, [moreOpen, radialOn, setMoreOpen]);

  return (
    <div className={styles.fly} ref={wrapRef}>
      <button
        type="button"
        className={styles.btn}
        data-more-trigger=""
        aria-label="More"
        aria-expanded={moreOpen}
        title="File and canvas"
        onClick={() => setMoreOpen(!moreOpen)}
      >
        <MoreIcon />
      </button>
      {moreOpen && !radialOn ? compact ? <MoreSheet chrome={chrome} /> : <MorePopover chrome={chrome} /> : null}
    </div>
  );
}
