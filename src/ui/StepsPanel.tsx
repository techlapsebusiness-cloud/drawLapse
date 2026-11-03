import { useSyncExternalStore } from "react";
import { applyStyleToSelection } from "../engine/selection";
import { getSelectionEpoch, scene, subscribeSelection } from "../engine/scene";
import { maxStep, setStepProgress, stepProgress, subscribeSteps } from "../engine/steps";
import { useUI } from "./store";
import styles from "./StepsPanel.module.css";

function stepEpoch(): number {
  return Math.round(stepProgress() * 1000) + maxStep() * 10000;
}

export function StepsPanel() {
  const open = useUI((s) => s.stepsOpen);
  const setOpen = useUI((s) => s.setStepsOpen);
  useSyncExternalStore(subscribeSteps, stepEpoch, stepEpoch);
  useSyncExternalStore(subscribeSelection, getSelectionEpoch, getSelectionEpoch);
  if (!open) return null;
  const total = Math.max(1, maxStep());
  const progress = stepProgress();
  const selected = scene.selectedIds.length > 0;
  const currentStep = Math.round(progress * total);

  return (
    <div className={styles.panel} role="dialog" aria-label="Build-up steps">
      <div className={styles.head}>
        <strong>Steps</strong>
        <button type="button" className={styles.close} onClick={() => setOpen(false)} aria-label="Close steps">
          Close
        </button>
      </div>
      <label className={styles.row}>
        Playback
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={progress}
          onChange={(event) => setStepProgress(Number(event.target.value))}
        />
      </label>
      <p className={styles.meta}>
        Showing step {currentStep} of {total}
      </p>
      <div className={styles.row}>
        <button type="button" disabled={!selected} onClick={() => applyStyleToSelection({ step: 0 })}>
          Always on
        </button>
        <button
          type="button"
          disabled={!selected}
          onClick={() => applyStyleToSelection({ step: Math.max(1, currentStep || 1) })}
        >
          Assign here
        </button>
        <button type="button" disabled={!selected} onClick={() => applyStyleToSelection({ step: total + 1 })}>
          New step
        </button>
      </div>
    </div>
  );
}
