import { useUI } from "./store";
import styles from "./Toolbar.module.css";

export function Toolbar() {
  const tool = useUI((s) => s.tool);
  const setTool = useUI((s) => s.setTool);

  return (
    <div className={styles.bar}>
      <button
        type="button"
        className={styles.btn}
        aria-label="Pencil"
        aria-pressed={tool === "pen"}
        onClick={() => setTool("pen")}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M15.2 4.3 19.7 8.8 8.4 20.1H3.9v-4.5L15.2 4.3Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="m13.4 6.1 4.5 4.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
          />
        </svg>
      </button>
      <button
        type="button"
        className={styles.btn}
        aria-label="Eraser"
        aria-pressed={tool === "eraser"}
        onClick={() => setTool("eraser")}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M5.2 14.4 12.3 7.3a2 2 0 0 1 2.8 0l3.6 3.6a2 2 0 0 1 0 2.8l-5.8 5.8H7.4Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M7.4 19.5h11.2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </svg>
      </button>
      <span className={styles.swatch} title="Black" aria-label="Color black" />
    </div>
  );
}
