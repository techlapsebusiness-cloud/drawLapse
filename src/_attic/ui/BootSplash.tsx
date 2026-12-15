import styles from "./BootSplash.module.css";

type BootSplashProps = {
  leaving: boolean;
};

export function BootSplash({ leaving }: BootSplashProps) {
  return (
    <div
      className={styles.splash}
      data-leaving={leaving ? "true" : "false"}
      role="status"
      aria-live="polite"
      aria-label="drawLapse"
    >
      <svg className={styles.mark} viewBox="0 0 32 32" aria-hidden="true">
        <path
          className={styles.stroke}
          pathLength="1"
          d="M6 16C6 9.8 11.2 9.8 16 16C20.8 22.2 26 22.2 26 16C26 9.8 20.8 9.8 16 16C11.2 22.2 6 22.2 6 16Z"
          fill="none"
          stroke="#f0ece4"
          strokeWidth="3.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle className={styles.particle} cx="22.55" cy="11.05" r="2.35" fill="#6965db" />
      </svg>
      <p className={styles.word}>drawLapse</p>
    </div>
  );
}
