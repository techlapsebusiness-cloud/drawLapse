import { useRef } from "react";
import { helpSections } from "../shortcuts";
import { useUI } from "./store";
import { useFocusTrap } from "./useFocusTrap";
import styles from "./ExportDialog.module.css";

export function ShortcutsModal() {
  const open = useUI((s) => s.helpOpen);
  const setHelpOpen = useUI((s) => s.setHelpOpen);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, open);
  if (!open) return null;

  return (
    <div className={styles.overlay} role="presentation" onClick={() => setHelpOpen(false)}>
      <div
        ref={dialogRef}
        className={`${styles.panel} ${styles.helpPanel}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.head}>
          <h2 id="shortcuts-title">Keyboard shortcuts</h2>
          <button type="button" className={styles.close} aria-label="Close shortcuts" onClick={() => setHelpOpen(false)}>
            Esc
          </button>
        </div>
        <div className={styles.helpGrid}>
          {helpSections().map((section) => (
            <section key={section.title}>
              <h3>{section.title}</h3>
              <ul>
                {section.rows.map((row) => (
                  <li key={row.action}>
                    <span className={styles.helpKeys}>
                      {row.keys.map((key) => (
                        <kbd key={key}>{key}</kbd>
                      ))}
                    </span>
                    <span>{row.action}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
