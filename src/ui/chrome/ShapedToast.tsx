import { useEffect, useState } from "react";
import { pendingRecognition, revertRecognition } from "../../engine/commands";
import { useUI } from "../store";
import type { Chrome } from "./useChrome";
import styles from "./chrome.module.css";

const LABELS: Record<string, string> = {
  circle: "Circle",
  rect: "Rectangle",
  polygon: "Polygon",
  cylinder: "Cylinder",
  connector: "Connector",
};

/** Escape hatch for silent stroke recognition: offers the raw ink back for a few seconds. */
export function ShapedToast({ chrome }: { chrome: Chrome }) {
  const notice = useUI((s) => s.shapedNotice);
  const dismissShaped = useUI((s) => s.dismissShaped);
  const [fade, setFade] = useState(false);

  useEffect(() => {
    if (!notice) return;
    setFade(false);
    const out = window.setTimeout(() => {
      if (chrome.reduceMotion) dismissShaped();
      else setFade(true);
    }, 4000);
    const gone = window.setTimeout(() => dismissShaped(), chrome.reduceMotion ? 4000 : 4200);
    return () => {
      window.clearTimeout(out);
      window.clearTimeout(gone);
    };
  }, [notice, chrome.reduceMotion, dismissShaped]);

  if (!notice) return null;
  const label = LABELS[notice.label] ?? "Shape";
  return (
    <div className={styles.toast} data-fade={fade ? "out" : "in"} role="status">
      <span>{label} from ink</span>
      <button
        type="button"
        className={styles.toastBtn}
        onClick={() => {
          if (pendingRecognition()) revertRecognition();
          dismissShaped();
        }}
      >
        Keep ink
      </button>
    </div>
  );
}
