import { useRef } from "react";
import { PAPER_THEME_LIST, type PaperTheme } from "../engine/theme";
import { useUI } from "./store";
import { useFocusTrap } from "./useFocusTrap";
import styles from "./ExportDialog.module.css";

const THEME_ORDER: PaperTheme[] = ["night", "paper"];

export function SettingsDialog() {
  const open = useUI((s) => s.settingsOpen);
  if (!open) return null;
  return <SettingsBody />;
}

function SettingsBody() {
  const setOpen = useUI((s) => s.setSettingsOpen);
  const paperTheme = useUI((s) => s.paperTheme);
  const setPaperTheme = useUI((s) => s.setPaperTheme);
  const showGrid = useUI((s) => s.showGrid);
  const setShowGrid = useUI((s) => s.setShowGrid);
  const tiltShading = useUI((s) => s.tiltShading);
  const setTiltShading = useUI((s) => s.setTiltShading);
  const close = () => setOpen(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, true);
  const themes = THEME_ORDER.map((id) => PAPER_THEME_LIST.find((theme) => theme.id === id)).filter(
    (theme): theme is (typeof PAPER_THEME_LIST)[number] => theme !== undefined,
  );

  return (
    <div className={styles.overlay} role="presentation" onClick={close}>
      <div
        ref={dialogRef}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.head}>
          <div>
            <h2 id="settings-title">Settings</h2>
            <p className={styles.sub}>Appearance, canvas, and how the pen reads tilt.</p>
          </div>
          <button type="button" className={styles.close} aria-label="Close settings" onClick={close}>
            Esc
          </button>
        </div>
        <form className={styles.form} onSubmit={(event) => event.preventDefault()}>
          <fieldset className={styles.field}>
            <legend>Appearance</legend>
            <div className={styles.settingsRow}>
              <span className={styles.settingsName}>Theme</span>
              <div className={styles.chips} role="group" aria-label="Theme">
                {themes.map((theme) => (
                  <button
                    key={theme.id}
                    type="button"
                    className={styles.chip}
                    aria-pressed={paperTheme === theme.id}
                    onClick={() => setPaperTheme(theme.id)}
                  >
                    {theme.label}
                  </button>
                ))}
              </div>
            </div>
          </fieldset>
          <fieldset className={styles.field}>
            <legend>Canvas</legend>
            <div className={styles.settingsRow}>
              <span className={styles.settingsName}>Grid</span>
              <div className={styles.chips} role="group" aria-label="Grid">
                <button type="button" className={styles.chip} aria-pressed={showGrid} onClick={() => setShowGrid(true)}>
                  On
                </button>
                <button type="button" className={styles.chip} aria-pressed={!showGrid} onClick={() => setShowGrid(false)}>
                  Off
                </button>
              </div>
            </div>
          </fieldset>
          <fieldset className={styles.field}>
            <legend>Input</legend>
            <div className={styles.settingsRow}>
              <span className={styles.settingsName}>Tilt shading</span>
              <div className={styles.chips} role="group" aria-label="Tilt shading">
                <button
                  type="button"
                  className={styles.chip}
                  aria-pressed={tiltShading}
                  onClick={() => setTiltShading(true)}
                >
                  On
                </button>
                <button
                  type="button"
                  className={styles.chip}
                  aria-pressed={!tiltShading}
                  onClick={() => setTiltShading(false)}
                >
                  Off
                </button>
              </div>
            </div>
          </fieldset>
        </form>
      </div>
    </div>
  );
}
