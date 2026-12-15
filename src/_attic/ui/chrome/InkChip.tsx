import { useUI } from "../store";
import { toolHasInk } from "./tools";
import { scrollPanelToInk } from "./PanelHost";
import styles from "./chrome.module.css";

export function InkChip() {
  const tool = useUI((s) => s.tool);
  const color = useUI((s) => s.color);
  const nibSize = useUI((s) => s.nibSize);
  const panelOpen = useUI((s) => s.panelOpen);
  const openPanel = useUI((s) => s.openPanel);
  if (!toolHasInk(tool)) return null;
  const size = Math.max(8, Math.min(18, nibSize + 4));
  const hex = color === "#000000" ? "#f0ece4" : color;
  return (
    <button
      type="button"
      className={styles.chip}
      aria-label="Ink options"
      aria-expanded={panelOpen}
      title="Colour and stroke"
      onClick={() => {
        openPanel();
        requestAnimationFrame(() => scrollPanelToInk());
      }}
    >
      <span className={styles.dot} style={{ width: size, height: size, background: hex }} />
      <span className={styles.caret} aria-hidden="true">
        ▾
      </span>
    </button>
  );
}
