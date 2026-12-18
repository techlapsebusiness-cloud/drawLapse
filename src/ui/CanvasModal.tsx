import { useEffect, useRef, type ReactNode } from "react";
import { backgroundFor, type BgPattern } from "../canvas/background";
import { Icon } from "./Icon";
import { BACKGROUNDS, CONTRASTS, FINGER_DRAWS, GAPS, SNAPS, THEMES, THEME_INK, THEME_PAPER, type Theme } from "./settings";
import { StrokePreview } from "./StrokePreview";
import { useUI } from "./store";
import { COMING } from "./shellConfig";
import { useFocusTrap } from "./useFocusTrap";
import styles from "./shell.module.css";

const ORIGIN = { x: 0, y: 0, zoom: 1 };
const PREVIEW = 48;

function Paper({ pattern, gap, contrast, theme, children }: { pattern: BgPattern; gap: number; contrast: number; theme: Theme; children?: ReactNode }) {
  const bg = backgroundFor(pattern, gap, contrast, THEME_INK[theme], ORIGIN);
  return (
    <span
      className={styles.paperPreview}
      style={{ backgroundColor: THEME_PAPER[theme], backgroundImage: bg.image, backgroundSize: bg.size, backgroundPosition: bg.position }}
    >
      {children}
    </span>
  );
}

function Choice({ checked, label, value, disabled, title, onPick, children }: {
  checked: boolean;
  label: string;
  value: string;
  disabled?: boolean;
  title?: string;
  onPick: () => void;
  children: ReactNode;
}) {
  return (
    <div className={styles.opt}>
      <button
        type="button"
        role="radio"
        aria-checked={checked}
        aria-label={label}
        aria-disabled={disabled || undefined}
        title={title ?? label}
        className={`${styles.cell} ${styles.bigCell}`}
        onClick={disabled ? undefined : onPick}
      >
        {children}
      </button>
      <span className={styles.val}>{value}</span>
    </div>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.modalGroup}>
      <span className={styles.popLabel}>{label}</span>
      <div className={styles.popRow} role="radiogroup" aria-label={label}>
        {children}
      </div>
    </div>
  );
}

export function CanvasModal() {
  const open = useUI((s) => s.canvasModal);
  const s = useUI();
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, open);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") useUI.getState().setCanvasModal(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;
  const close = (): void => s.setCanvasModal(false);
  /** Spacing and contrast need something to show even while the page is plain. */
  const shown: BgPattern = s.bgPattern === "none" ? "dots" : s.bgPattern;
  return (
    <div className={styles.scrim} onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label="Canvas settings" className={styles.modal}>
        <div className={styles.modalHead}>
          <h2 className={styles.panelTitle}>Canvas</h2>
          <button type="button" className={styles.cell} aria-label="Close" onClick={close}>
            <Icon name="close" />
          </button>
        </div>
        <Group label="Background">
          {BACKGROUNDS.map((p) => (
            <Choice key={p} checked={s.bgPattern === p} label={p} value={p} onPick={() => s.set("bgPattern", p)}>
              <Paper pattern={p} gap={s.bgGap} contrast={s.bgContrast} theme={s.theme} />
            </Choice>
          ))}
        </Group>
        <Group label="Spacing">
          {GAPS.map((g) => (
            <Choice key={g} checked={s.bgGap === g} label={`${g} px`} value={`${g}`} onPick={() => s.set("bgGap", g)}>
              <Paper pattern={shown} gap={g} contrast={s.bgContrast} theme={s.theme} />
            </Choice>
          ))}
        </Group>
        <Group label="Contrast">
          {CONTRASTS.map((c) => (
            <Choice key={c} checked={s.bgContrast === c} label={`${c * 100} %`} value={`${c * 100}`} onPick={() => s.set("bgContrast", c)}>
              <Paper pattern={shown} gap={s.bgGap} contrast={c} theme={s.theme} />
            </Choice>
          ))}
        </Group>
        <Group label="Snap">
          {SNAPS.map((v) => (
            <Choice key={v} checked={s.snap === v} label={`Snap ${v}`} value={v} disabled={v === "on"} title={v === "on" ? COMING.snap : undefined} onPick={() => s.set("snap", v)}>
              <Paper pattern="grid" gap={16} contrast={0.5} theme={s.theme}>
                <StrokePreview width={2} style="solid" color={THEME_INK[s.theme]} shape={v === "on" ? "flat" : "wave"} w={PREVIEW} h={PREVIEW} />
              </Paper>
            </Choice>
          ))}
        </Group>
        <Group label="Theme">
          {THEMES.map((t) => (
            <Choice key={t} checked={s.theme === t} label={`${t} theme`} value={t} onPick={() => s.set("theme", t)}>
              <Paper pattern={shown} gap={s.bgGap} contrast={s.bgContrast} theme={t}>
                <StrokePreview width={2.5} style="solid" color={THEME_INK[t]} shape="wave" w={PREVIEW} h={PREVIEW} />
              </Paper>
            </Choice>
          ))}
        </Group>
        <Group label="Finger draws">
          {FINGER_DRAWS.map((v) => (
            <Choice key={v} checked={s.fingerDraws === v} label={`Finger draws ${v}`} value={v} onPick={() => s.set("fingerDraws", v)}>
              <Paper pattern="none" gap={s.bgGap} contrast={s.bgContrast} theme={s.theme}>
                <StrokePreview width={2.5} style="solid" color={THEME_INK[s.theme]} shape={v === "on" ? "wave" : "flat"} w={PREVIEW} h={PREVIEW} />
              </Paper>
            </Choice>
          ))}
        </Group>
      </div>
    </div>
  );
}
