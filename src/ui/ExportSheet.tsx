import { useState } from "react";
import { renderBounds, sceneIsEmpty, scenePdf, sceneSvg } from "../canvas/export";
import { prefersReducedMotion } from "../canvas/live";
import { sceneVideo } from "../canvas/video";
import { exportBasename, serializeScene, type Scene } from "../canvas/scene";
import { useUI } from "./store";
import { isPro } from "../plan";
import styles from "./shell.module.css";

type Format = "png" | "svg" | "pdf" | "webm" | "json";

const FORMATS: Format[] = ["png", "svg", "pdf", "webm", "json"];
const SCALES = [1, 2, 3] as const;

function ownedBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function ExportSheet({ scene, onClose }: { scene: Scene; onClose: () => void }) {
  const [format, setFormat] = useState<Format>("png");
  const [scale, setScale] = useState<(typeof SCALES)[number]>(1);
  const [transparent, setTransparent] = useState(false);
  const [error, setError] = useState("");
  const filename = `${exportBasename(scene.name, scene.createdAt)}.${format}`;

  const run = (): void => {
    if (sceneIsEmpty(scene)) return;
    setError("");
    const ui = useUI.getState();
    const look = { theme: ui.theme, pattern: ui.bgPattern, gap: ui.bgGap, contrast: ui.bgContrast, transparent };
    try {
      if ((format === "svg" || format === "pdf" || format === "webm") && !isPro()) {
        setError(format === "webm" ? "Replay video is part of Pro." : "SVG and PDF are part of Pro.");
        return;
      }
      if (format === "webm") {
        void sceneVideo(scene, look, prefersReducedMotion())
          .then((blob) => {
            download(blob, filename);
            onClose();
          })
          .catch((err: unknown) => setError(err instanceof Error ? err.message : "Export failed."));
        return;
      }
      if (format === "json") {
        download(new Blob([serializeScene(scene)], { type: "application/json" }), filename);
      } else if (format === "svg") {
        const svg = sceneSvg(scene, look);
        if (!svg) return;
        download(new Blob([svg], { type: "image/svg+xml" }), filename);
      } else if (format === "pdf") {
        const pdf = scenePdf(scene, look);
        if (!pdf) return;
        download(new Blob([ownedBytes(pdf)], { type: "application/pdf" }), filename);
      } else {
        const canvas = renderBounds(scene, { ...look, scale });
        if (!canvas) return;
        canvas.toBlob((blob) => {
          if (!blob) {
            setError("Could not build the PNG.");
            return;
          }
          download(blob, filename);
          onClose();
        }, "image/png");
        return;
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed.");
    }
  };

  return (
    <div className={styles.scrim} onPointerDown={onClose}>
      <div
        className={`${styles.modal} ${styles.sheet}`}
        role="dialog"
        aria-label="Export"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className={styles.modalHead}>
          <strong>Export</strong>
          <button type="button" className={styles.btn} aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>
        <div className={styles.exportLine}>
          <span className={styles.exportKey}>Format</span>
          <div className={styles.choiceRow} role="radiogroup" aria-label="Format">
            {FORMATS.map((item) => {
              const locked = (item === "svg" || item === "pdf" || item === "webm") && !isPro();
              return (
              <button key={item} type="button" className={styles.choice} aria-pressed={format === item} aria-disabled={locked || undefined} onClick={() => { if (!locked) setFormat(item); }}>
                {locked ? `${item.toUpperCase()} · Pro` : item.toUpperCase()}
              </button>
              );
            })}
          </div>
        </div>
        {format === "png" ? (
          <div className={styles.exportLine}>
            <span className={styles.exportKey}>Scale</span>
            <div className={styles.choiceRow} role="radiogroup" aria-label="Scale">
              {SCALES.map((item) => (
                <button key={item} type="button" className={styles.choice} aria-pressed={scale === item} onClick={() => setScale(item)}>
                  {item}×
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {format === "png" || format === "svg" ? (
          <div className={styles.exportLine}>
            <span className={styles.exportKey}>Background</span>
            <div className={styles.choiceRow} role="radiogroup" aria-label="Background">
              <button type="button" className={styles.choice} aria-pressed={!transparent} onClick={() => setTransparent(false)}>
                Opaque
              </button>
              <button type="button" className={styles.choice} aria-pressed={transparent} onClick={() => setTransparent(true)}>
                Transparent
              </button>
            </div>
          </div>
        ) : null}
        <p className={styles.note}>{filename}</p>
        {error ? <p className={styles.errorText}>{error}</p> : null}
        <button type="button" className={styles.btn} onClick={run}>
          Download
        </button>
      </div>
    </div>
  );
}
