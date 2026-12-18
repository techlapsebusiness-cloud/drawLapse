import { useEffect, useRef, useState } from "react";
import { STROKE_STYLES } from "../canvas/scene";
import { Popover } from "./Popover";
import { NEUTRALS, OPACITIES, PALETTE, SIZES, STYLE_LABEL, STYLE_PREVIEW_PX, THEME_INK, normalizeHex } from "./settings";
import { StrokePreview } from "./StrokePreview";
import { useUI } from "./store";
import styles from "./shell.module.css";

const PREVIEW = 28;

const pct = (v: number): string => `${Math.round(v * 100)}`;

function StylePopover() {
  const style = useUI((s) => s.penStyle);
  const ink = THEME_INK[useUI((s) => s.theme)];
  return (
    <Popover name="style" label="Stroke style" width="var(--pop-style)">
      <div className={styles.popRow} role="radiogroup" aria-label="Stroke style">
        {STROKE_STYLES.map((s, i) => (
          <div key={s} className={styles.opt}>
            <button
              type="button"
              role="radio"
              aria-checked={style === s}
              className={styles.cell}
              title={`${STYLE_LABEL[s]} (${i + 1})`}
              onClick={() => {
                useUI.getState().set("penStyle", s);
                useUI.getState().closePopover();
              }}
            >
              <StrokePreview width={STYLE_PREVIEW_PX} style={s} color={ink} w={PREVIEW} h={PREVIEW} />
            </button>
            <span className={styles.val}>{STYLE_LABEL[s]}</span>
          </div>
        ))}
      </div>
    </Popover>
  );
}

function SizePopover() {
  const size = useUI((s) => s.penSize);
  const opacity = useUI((s) => s.penOpacity);
  const color = useUI((s) => s.penColor);
  const ink = THEME_INK[useUI((s) => s.theme)];
  const set = useUI((s) => s.set);
  return (
    <Popover name="size" label="Size and opacity" width="var(--pop-size)">
      <div className={styles.popHead}>
        <span>Size</span>
        <span className={styles.val}>{size} px</span>
      </div>
      <div className={styles.popRow} role="radiogroup" aria-label="Size">
        {SIZES.map((s) => (
          <div key={s} className={styles.opt}>
            <button type="button" role="radio" aria-checked={size === s} aria-label={`${s} px`} className={styles.cell} onClick={() => set("penSize", s)}>
              <StrokePreview width={s} style="solid" color={ink} w={PREVIEW} h={PREVIEW} />
            </button>
            <span className={styles.val}>{s}</span>
          </div>
        ))}
      </div>
      <div className={styles.popHead}>
        <span>Opacity</span>
        <span className={styles.val}>{pct(opacity)} %</span>
      </div>
      <div className={styles.popRow} role="radiogroup" aria-label="Opacity">
        {OPACITIES.map((o) => (
          <div key={o} className={styles.opt}>
            <button type="button" role="radio" aria-checked={opacity === o} aria-label={`${pct(o)} %`} className={styles.cell} onClick={() => set("penOpacity", o)}>
              <span className={styles.fill} style={{ background: color, opacity: o }} />
            </button>
            <span className={styles.val}>{pct(o)}</span>
          </div>
        ))}
      </div>
    </Popover>
  );
}

function Swatch({ color }: { color: string }) {
  const selected = useUI((s) => s.penColor === color);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={color}
      title={color}
      className={styles.swatchCell}
      style={{ background: color }}
      onClick={() => useUI.getState().pickColor(color)}
    />
  );
}

function CustomColor() {
  const color = useUI((s) => s.penColor);
  /** What is being typed; null shows the current colour. */
  const [draft, setDraft] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const input = picker.current;
    if (!input) return;
    const onChange = (): void => useUI.getState().pickColor(input.value);
    input.addEventListener("change", onChange);
    return () => input.removeEventListener("change", onChange);
  }, []);
  const commit = (): void => {
    const hex = draft === null ? null : normalizeHex(draft);
    if (hex) useUI.getState().pickColor(hex);
    setDraft(null);
  };
  return (
    <div className={styles.custom}>
      <button
        type="button"
        className={`${styles.swatchCell} ${styles.spectrum}`}
        aria-label="Custom colour"
        title="Custom colour"
        onClick={() => {
          const input = picker.current;
          if (!input) return;
          if (typeof input.showPicker === "function") {
            try {
              input.showPicker();
              return;
            } catch {
              // Falls through to click() where showPicker is refused.
            }
          }
          input.click();
        }}
      />
      <input
        ref={picker}
        type="color"
        className={styles.hiddenPicker}
        tabIndex={-1}
        aria-hidden="true"
        value={color}
        onChange={(e) => useUI.getState().set("penColor", e.target.value)}
      />
      <input
        type="text"
        className={styles.hex}
        aria-label="Hex colour"
        spellCheck={false}
        autoComplete="off"
        maxLength={7}
        value={draft ?? color}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
      />
    </div>
  );
}

function ColourPopover() {
  const recent = useUI((s) => s.recent);
  return (
    <Popover name="colour" label="Colour" width="var(--pop-colour)">
      <div role="radiogroup" aria-label="Colour" className={styles.swatches}>
        {recent.length > 0 ? (
          <>
            <span className={styles.popLabel}>Recent</span>
            <div className={styles.swatchRow}>
              {recent.map((c) => (
                <Swatch key={c} color={c} />
              ))}
            </div>
          </>
        ) : null}
        <span className={styles.popLabel}>Palette</span>
        {PALETTE.map((row, i) => (
          <div key={i} className={styles.swatchRow}>
            {row.map((c) => (
              <Swatch key={c} color={c} />
            ))}
          </div>
        ))}
        <div className={styles.swatchRow}>
          {NEUTRALS.map((c) => (
            <Swatch key={c} color={c} />
          ))}
        </div>
      </div>
      <span className={styles.popLabel}>Custom</span>
      <CustomColor />
    </Popover>
  );
}

export function PenPopovers() {
  return (
    <>
      <ColourPopover />
      <SizePopover />
      <StylePopover />
    </>
  );
}
