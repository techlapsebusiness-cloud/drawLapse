import styles from "./menu.module.css";

export function SwitchTrack({ on }: { on: boolean }) {
  return (
    <span className={styles.switch} data-on={on ? "true" : "false"} aria-hidden="true">
      <span className={styles.knob} />
    </span>
  );
}
