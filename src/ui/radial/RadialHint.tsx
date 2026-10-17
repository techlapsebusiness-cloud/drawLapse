import type { Chrome } from "../chrome/useChrome";
import { canUseRadial } from "./useRadial";
import { useUI } from "../store";
import menu from "../menu/menu.module.css";
import styles from "./radial.module.css";

export function RadialHint({ chrome }: { chrome: Chrome }) {
  const pref = useUI((s) => s.radialPref);
  const seen = useUI((s) => s.radialHintSeen);
  const strokes = useUI((s) => s.sessionStrokes);
  const helpOpen = useUI((s) => s.helpOpen);
  const exportOpen = useUI((s) => s.exportOpen);
  const searchOpen = useUI((s) => s.searchOpen);
  const moreOpen = useUI((s) => s.moreOpen);
  const mark = useUI((s) => s.markRadialHintSeen);
  const setPref = useUI((s) => s.setRadialPref);

  const show =
    canUseRadial(chrome) &&
    pref === null &&
    !seen &&
    strokes >= 3 &&
    !helpOpen &&
    !exportOpen &&
    !searchOpen &&
    !moreOpen;

  if (!show) return null;

  return (
    <div className={`${menu.popover} ${styles.hintCard}`} role="dialog" aria-label="Floating toolbar">
      <p className={styles.hintTitle}>Put tools under your hand</p>
      <p className={styles.hintCopy}>The floating toolbar follows you. Drag it, tap to bloom.</p>
      <div className={styles.hintActions}>
        <button
          type="button"
          className={styles.hintPrimary}
          onClick={() => {
            mark();
            setPref(true);
          }}
        >
          Try it
        </button>
        <button type="button" className={styles.hintGhost} onClick={() => mark()}>
          Not now
        </button>
      </div>
    </div>
  );
}
