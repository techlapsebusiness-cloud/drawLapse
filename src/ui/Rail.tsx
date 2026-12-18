import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { STYLE_LABEL, STYLE_PREVIEW_PX, THEME_INK } from "./settings";
import { RAIL_GROUPS } from "./shellConfig";
import { StrokePreview } from "./StrokePreview";
import { useUI, type PopoverName } from "./store";
import styles from "./shell.module.css";

/** Inside a rail cell; fits the 38 and 46 px cells with the border. */
const CELL_PREVIEW = 30;

function StateCell({ name, label, children }: { name: PopoverName; label: string; children: ReactNode }) {
  const open = useUI((s) => s.popover === name);
  return (
    <button
      type="button"
      className={styles.cell}
      data-popover-trigger={name}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={label}
      title={label}
      onClick={() => useUI.getState().togglePopover(name)}
    >
      {children}
    </button>
  );
}

export function Rail() {
  const tool = useUI((s) => s.tool);
  const setTool = useUI((s) => s.setTool);
  const color = useUI((s) => s.penColor);
  const opacity = useUI((s) => s.penOpacity);
  const size = useUI((s) => s.penSize);
  const style = useUI((s) => s.penStyle);
  const ink = THEME_INK[useUI((s) => s.theme)];
  const modal = useUI((s) => s.canvasModal);
  return (
    <nav className={styles.rail} aria-label="Tools">
      {RAIL_GROUPS.flat().map((item) => (
        <button
          key={item.tool}
          type="button"
          className={styles.cell}
          aria-label={`${item.label} (${item.key})`}
          title={`${item.label} (${item.key})`}
          aria-pressed={tool === item.tool}
          onClick={() => setTool(item.tool)}
        >
          <Icon name={item.icon} />
        </button>
      ))}
      <span className={styles.railSep} />
      <StateCell name="colour" label={`Colour ${color}`}>
        <span className={styles.fill} style={{ background: color, opacity }} />
      </StateCell>
      <StateCell name="size" label={`Size ${size} px, opacity ${Math.round(opacity * 100)} %`}>
        <StrokePreview width={size} style="solid" color={ink} w={CELL_PREVIEW} h={CELL_PREVIEW} />
      </StateCell>
      <StateCell name="style" label={`Style ${STYLE_LABEL[style]}`}>
        <StrokePreview width={STYLE_PREVIEW_PX} style={style} color={ink} w={CELL_PREVIEW} h={CELL_PREVIEW} />
      </StateCell>
      <span className={styles.railSep} />
      <button
        type="button"
        className={`${styles.cell} ${styles.railEnd}`}
        aria-label="Canvas settings"
        title="Canvas settings"
        aria-haspopup="dialog"
        aria-expanded={modal}
        onClick={() => useUI.getState().setCanvasModal(true)}
      >
        <Icon name="canvas" />
      </button>
    </nav>
  );
}
