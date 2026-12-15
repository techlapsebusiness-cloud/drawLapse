import { Icon } from "./Icon";
import { COMING, RAIL_GROUPS } from "./shellConfig";
import { useUI } from "./store";
import styles from "./shell.module.css";

export function Rail() {
  const tool = useUI((s) => s.tool);
  const setTool = useUI((s) => s.setTool);
  return (
    <nav className={styles.rail} aria-label="Tools">
      {RAIL_GROUPS.map((group, i) => (
        <div key={i} style={{ display: "contents" }}>
          {i > 0 ? <span className={styles.railSep} /> : null}
          {group.map((item) => (
            <button
              key={item.tool}
              type="button"
              className={styles.btn}
              aria-label={`${item.label} (${item.key})`}
              title={`${item.label} (${item.key})`}
              aria-pressed={tool === item.tool}
              onClick={() => setTool(item.tool)}
            >
              <Icon name={item.icon} />
            </button>
          ))}
        </div>
      ))}
      <span className={styles.railSep} />
      <button type="button" className={`${styles.btn} ${styles.railEnd}`} aria-label="Settings" aria-disabled="true" title={COMING.settings}>
        <Icon name="settings" />
      </button>
    </nav>
  );
}
