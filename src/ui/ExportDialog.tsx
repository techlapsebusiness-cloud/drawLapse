import { useEffect, useMemo, useRef, useState } from "react";
import { useFocusTrap } from "./useFocusTrap";
import {
  DEFAULT_EXPORT,
  PAPER_SIZES_MM,
  downloadJpeg,
  downloadPdf,
  downloadPng,
  paperSizeMm,
  previewPage,
  printPage,
  type ExportSettings,
  type PageAlign,
  type PaperId,
} from "../engine/export";
import { downloadSvg } from "../engine/exportSvg";
import { downloadGif } from "../engine/exportGif";
import {
  DEFAULT_VIDEO,
  VIDEO_FPS,
  VIDEO_SIZES,
  clampVideoSettings,
  downloadVideo,
  previewVideoFrame,
  sceneHasLiveMotion,
  videoFrameCount,
  type VideoDuration,
  type VideoExportSettings,
  type VideoProgress,
  type VideoSizeId,
} from "../engine/exportVideo";
import { preloadSceneImages } from "../engine/images";
import { useLicenseTier } from "./useLicense";
import { useUI } from "./store";
import styles from "./ExportDialog.module.css";

const PAPERS = (Object.keys(PAPER_SIZES_MM) as PaperId[]).map((id) => ({
  id,
  label: PAPER_SIZES_MM[id].label,
}));

const MARGINS = [8, 12, 18, 25];

const SCALES: { id: ExportSettings["scale"]; label: string }[] = [
  { id: "fit", label: "Fit page" },
  { id: "fit-width", label: "Fit width" },
  { id: "actual", label: "100%" },
  { id: "custom", label: "Custom" },
];

const ALIGNS: { id: PageAlign; label: string }[] = [
  { id: "tl", label: "Top left" },
  { id: "t", label: "Top" },
  { id: "tr", label: "Top right" },
  { id: "l", label: "Left" },
  { id: "c", label: "Center" },
  { id: "r", label: "Right" },
  { id: "bl", label: "Bottom left" },
  { id: "b", label: "Bottom" },
  { id: "br", label: "Bottom right" },
];

const DURATIONS: VideoDuration[] = [4, 6, 8];
const VIDEO_SIZE_IDS = Object.keys(VIDEO_SIZES) as VideoSizeId[];

type ExportMode = "page" | "video";

export function ExportDialog() {
  const open = useUI((s) => s.exportOpen);
  if (!open) return null;
  return <ExportDialogBody />;
}

function ExportDialogBody() {
  const setExportOpen = useUI((s) => s.setExportOpen);
  const exportTab = useUI((s) => s.exportTab);
  const pro = useLicenseTier() === "pro";
  const [mode, setMode] = useState<ExportMode>(exportTab);
  const [settings, setSettings] = useState<ExportSettings>(DEFAULT_EXPORT);
  const [videoDraft, setVideoDraft] = useState<VideoExportSettings>(DEFAULT_VIDEO);
  const video = clampVideoSettings(videoDraft, pro);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [videoPreview, setVideoPreview] = useState("");
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const [progress, setProgress] = useState<VideoProgress | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, true);

  const preview = useMemo(() => {
    try {
      return previewPage(settings);
    } catch {
      return "";
    }
  }, [settings]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (mode !== "video") return;
    let cancelled = false;
    let raf = 0;
    void preloadSceneImages()
      .then(async () => {
        if (cancelled) return;
        try {
          setVideoPreview(previewVideoFrame(video));
        } catch {
          setVideoPreview("");
        }
        const { createVideoCanvas, paintVideoFrame } = await import("../engine/exportVideo");
        if (cancelled) return;
        const source = createVideoCanvas(video);
        const target = previewCanvasRef.current;
        if (!target) return;
        const ctx = target.getContext("2d");
        if (!ctx) return;
        target.width = Math.min(480, source.width);
        target.height = Math.round((target.width / source.width) * source.height);
        const start = performance.now();
        const tick = (now: number): void => {
          if (cancelled) return;
          const t = video.motion ? ((now - start) / 1000) % video.durationSec : 0;
          paintVideoFrame(source, video, t * 1000);
          ctx.drawImage(source, 0, 0, target.width, target.height);
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      })
      .catch(() => {
        if (!cancelled) setVideoPreview("");
      });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [mode, video]);

  const paper = paperSizeMm(settings);
  const paperLabel = `${PAPER_SIZES_MM[settings.paper].label} · ${settings.landscape ? "Landscape" : "Portrait"}`;
  const size = VIDEO_SIZES[video.size];
  const hasMotion = sceneHasLiveMotion();
  const videoBusy = busy === "video";

  const patch = (partial: Partial<ExportSettings>): void => {
    setSettings((prev) => ({ ...prev, ...partial }));
  };

  const patchVideo = (partial: Partial<VideoExportSettings>): void => {
    setVideoDraft((prev) => ({ ...prev, ...partial }));
  };

  const close = (): void => {
    if (videoBusy) return;
    setExportOpen(false);
  };

  const run = async (label: string, action: () => Promise<void>): Promise<void> => {
    if (busy) return;
    setBusy(label);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  };

  const runVideo = async (): Promise<void> => {
    if (busy) return;
    const ac = new AbortController();
    abortRef.current = ac;
    setBusy("video");
    setError(null);
    const exportVideo = clampVideoSettings(video, pro);
    setProgress({ frame: 0, total: videoFrameCount(exportVideo) });
    try {
      await downloadVideo(exportVideo, {
        signal: ac.signal,
        onProgress: setProgress,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      abortRef.current = null;
      setBusy(null);
      setProgress(null);
    }
  };

  const cancelVideo = (): void => {
    abortRef.current?.abort();
  };

  return (
    <div className={styles.overlay} role="presentation" onClick={close}>
      <div
        ref={dialogRef}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.head}>
          <div>
            <h2 id="export-title">Export & print</h2>
            <p className={styles.sub}>
              {mode === "video"
                ? "Download a short loop of the live diagram. Arrows, stamps, and architecture logos stay in motion."
                : "Theme, white, or transparent. Print and PDF use a white page. Footer is always included."}
            </p>
          </div>
          <button type="button" className={styles.close} aria-label="Close export" disabled={videoBusy} onClick={close}>
            Esc
          </button>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="Export type">
          <button
            type="button"
            className={styles.tab}
            role="tab"
            aria-selected={mode === "page"}
            disabled={videoBusy}
            onClick={() => setMode("page")}
          >
            Page
          </button>
          <button
            type="button"
            className={styles.tab}
            role="tab"
            aria-selected={mode === "video"}
            disabled={videoBusy}
            onClick={() => setMode("video")}
          >
            Video
          </button>
        </div>

        <div className={styles.preview}>
          {mode === "page" ? (
            preview ? (
              <img src={preview} alt={`Preview of ${paperLabel}`} />
            ) : (
              <div className={styles.previewEmpty}>Could not build preview</div>
            )
          ) : (
            <>
              <canvas ref={previewCanvasRef} className={styles.previewCanvas} aria-label="Animated video preview" />
              {!videoPreview ? <div className={styles.previewEmpty}>Could not build preview</div> : null}
            </>
          )}
          <span className={styles.previewCap}>
            {mode === "page"
              ? `${paperLabel} · ${paper.w.toFixed(0)} × ${paper.h.toFixed(0)} mm`
              : `${video.durationSec}s · ${VIDEO_FPS}fps · ${video.motion ? "live motion" : "still"} · ${size.w} × ${size.h}`}
          </span>
        </div>

        {mode === "page" ? (
          <form className={styles.form} onSubmit={(event) => event.preventDefault()}>
            <fieldset className={styles.field}>
              <legend>Source</legend>
              <div className={styles.chips}>
                <Chip pressed={settings.source === "drawing"} onClick={() => patch({ source: "drawing" })}>
                  Entire drawing
                </Chip>
                <Chip pressed={settings.source === "view"} onClick={() => patch({ source: "view" })}>
                  Current view
                </Chip>
                <Chip pressed={settings.source === "selection"} onClick={() => patch({ source: "selection" })}>
                  Selection
                </Chip>
              </div>
            </fieldset>

            <fieldset className={styles.field}>
              <legend>Paper</legend>
              <div className={styles.chips}>
                {PAPERS.map((item) => (
                  <Chip key={item.id} pressed={settings.paper === item.id} onClick={() => patch({ paper: item.id })}>
                    {item.label}
                  </Chip>
                ))}
              </div>
            </fieldset>

            <fieldset className={styles.field}>
              <legend>Orientation</legend>
              <div className={styles.chips}>
                <Chip pressed={!settings.landscape} onClick={() => patch({ landscape: false })}>
                  Portrait
                </Chip>
                <Chip pressed={settings.landscape} onClick={() => patch({ landscape: true })}>
                  Landscape
                </Chip>
              </div>
            </fieldset>

            <fieldset className={styles.field}>
              <legend>Margins</legend>
              <div className={styles.chips}>
                {MARGINS.map((mm) => (
                  <Chip key={mm} pressed={settings.marginMm === mm} onClick={() => patch({ marginMm: mm })}>
                    {`${mm} mm`}
                  </Chip>
                ))}
                <label className={styles.numLabel}>
                  Custom
                  <input
                    className={styles.num}
                    type="number"
                    min={0}
                    max={80}
                    step={1}
                    value={settings.marginMm}
                    onChange={(event) => {
                      const next = Number(event.target.value);
                      if (Number.isFinite(next)) patch({ marginMm: Math.max(0, next) });
                    }}
                  />
                  <span>mm</span>
                </label>
              </div>
            </fieldset>

            <fieldset className={styles.field}>
              <legend>Scale</legend>
              <div className={styles.chips}>
                {SCALES.map((item) => (
                  <Chip key={item.id} pressed={settings.scale === item.id} onClick={() => patch({ scale: item.id })}>
                    {item.label}
                  </Chip>
                ))}
                {settings.scale === "custom" ? (
                  <label className={styles.numLabel}>
                    <input
                      className={styles.num}
                      type="number"
                      min={5}
                      max={400}
                      step={5}
                      value={settings.customScale}
                      onChange={(event) => {
                        const next = Number(event.target.value);
                        if (Number.isFinite(next)) {
                          patch({ customScale: Math.max(1, next) });
                        }
                      }}
                    />
                    <span>%</span>
                  </label>
                ) : null}
              </div>
            </fieldset>

            <fieldset className={styles.field}>
              <legend>Align</legend>
              <div className={styles.align} role="group" aria-label="Alignment">
                {ALIGNS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={styles.alignBtn}
                    aria-label={item.label}
                    aria-pressed={settings.align === item.id}
                    title={item.label}
                    onClick={() => patch({ align: item.id })}
                  />
                ))}
              </div>
            </fieldset>

            <fieldset className={styles.field}>
              <legend>Background</legend>
              <div className={styles.chips}>
                <Chip pressed={settings.background === "theme"} onClick={() => patch({ background: "theme" })}>
                  Theme
                </Chip>
                <Chip pressed={settings.background === "white"} onClick={() => patch({ background: "white" })}>
                  Paper
                </Chip>
                <Chip pressed={settings.background === "transparent"} onClick={() => patch({ background: "transparent" })}>
                  Transparent
                </Chip>
              </div>
            </fieldset>

            <fieldset className={styles.field}>
              <legend>Grid</legend>
              <div className={styles.chips}>
                <Chip pressed={!settings.grid} onClick={() => patch({ grid: false })}>
                  Off
                </Chip>
                <Chip pressed={settings.grid} onClick={() => patch({ grid: true })}>
                  On
                </Chip>
              </div>
            </fieldset>
          </form>
        ) : (
          <form className={styles.form} onSubmit={(event) => event.preventDefault()}>
            <fieldset className={styles.field}>
              <legend>Source</legend>
              <div className={styles.chips}>
                <Chip pressed={video.source === "drawing"} onClick={() => patchVideo({ source: "drawing" })}>
                  Entire drawing
                </Chip>
                <Chip pressed={video.source === "view"} onClick={() => patchVideo({ source: "view" })}>
                  Current view
                </Chip>
                <Chip pressed={video.source === "selection"} onClick={() => patchVideo({ source: "selection" })}>
                  Selection
                </Chip>
              </div>
            </fieldset>

            <fieldset className={styles.field}>
              <legend>Length</legend>
              <div className={styles.chips}>
                {DURATIONS.map((sec) => (
                  <Chip
                    key={sec}
                    pressed={video.durationSec === sec}
                    onClick={() => {
                      if (!pro && sec !== 4) return;
                      patchVideo({ durationSec: sec });
                    }}
                  >
                    {`${sec} s${pro || sec === 4 ? "" : " · Pro"}`}
                  </Chip>
                ))}
              </div>
            </fieldset>

            <fieldset className={styles.field}>
              <legend>Size</legend>
              <div className={styles.chips}>
                {VIDEO_SIZE_IDS.map((id) => (
                  <Chip
                    key={id}
                    pressed={video.size === id}
                    onClick={() => {
                      if (!pro && id !== "720p") return;
                      patchVideo({ size: id });
                    }}
                  >
                    {`${VIDEO_SIZES[id].label}${pro || id === "720p" ? "" : " · Pro"}`}
                  </Chip>
                ))}
              </div>
            </fieldset>

            <fieldset className={styles.field}>
              <legend>Background</legend>
              <div className={styles.chips}>
                <Chip pressed={video.background === "theme"} onClick={() => patchVideo({ background: "theme" })}>
                  Theme
                </Chip>
                <Chip pressed={video.background === "white"} onClick={() => patchVideo({ background: "white" })}>
                  Paper
                </Chip>
                <Chip pressed={video.background === "transparent"} onClick={() => patchVideo({ background: "transparent" })}>
                  Transparent
                </Chip>
              </div>
            </fieldset>

            <fieldset className={styles.field}>
              <legend>Motion</legend>
              <div className={styles.chips}>
                <Chip pressed={video.motion} onClick={() => patchVideo({ motion: true })}>
                  Live
                </Chip>
                <Chip pressed={!video.motion} onClick={() => patchVideo({ motion: false })}>
                  Still
                </Chip>
              </div>
            </fieldset>

            <fieldset className={styles.field}>
              <legend>Speed</legend>
              <div className={styles.chips}>
                {([0.5, 1, 2] as const).map((scale) => (
                  <Chip
                    key={scale}
                    pressed={(video.motionScale ?? 1) === scale}
                    onClick={() => patchVideo({ motionScale: scale })}
                  >
                    {scale === 0.5 ? "½×" : scale === 2 ? "2×" : "1×"}
                  </Chip>
                ))}
              </div>
            </fieldset>
            {video.motion && !hasMotion ? (
              <p className={styles.hint}>Add arrows or components to see motion in the video.</p>
            ) : null}
            {pro ? null : (
              <p className={styles.hint}>
                Free video is 720p, 4s, watermarked.{" "}
                <a href="/#get-pro">Get Pro</a> for 1080p, 8s, no watermark.
              </p>
            )}
          </form>
        )}

        {error ? <p className={styles.error}>{error}</p> : null}
        {progress ? (
          <p className={styles.progress} aria-live="polite">
            Rendering {progress.frame} / {progress.total}
          </p>
        ) : null}

        <div className={styles.actions}>
          {mode === "page" ? (
            <>
              <button
                type="button"
                className={styles.primary}
                disabled={Boolean(busy)}
                onClick={() => void run("print", () => printPage(settings))}
              >
                {busy === "print" ? "Printing…" : "Print"}
              </button>
              <button
                type="button"
                className={styles.action}
                disabled={Boolean(busy)}
                onClick={() => void run("png", () => downloadPng(settings, 2))}
              >
                {busy === "png" ? "Saving…" : "PNG 2×"}
              </button>
              <button
                type="button"
                className={styles.action}
                disabled={Boolean(busy)}
                onClick={() => void run("png3", () => downloadPng(settings, 3))}
              >
                {busy === "png3" ? "Saving…" : "PNG 3×"}
              </button>
              <button
                type="button"
                className={styles.action}
                disabled={Boolean(busy)}
                onClick={() => void run("jpeg", () => downloadJpeg(settings))}
              >
                {busy === "jpeg" ? "Saving…" : "JPEG"}
              </button>
              <button
                type="button"
                className={styles.action}
                disabled={Boolean(busy)}
                onClick={() => void run("pdf", () => downloadPdf(settings))}
              >
                {busy === "pdf" ? "Saving…" : "PDF"}
              </button>
              <button
                type="button"
                className={styles.action}
                disabled={Boolean(busy)}
                onClick={() => void run("svg", () => downloadSvg(settings))}
              >
                {busy === "svg" ? "Saving…" : "SVG"}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={styles.primary}
                disabled={Boolean(busy)}
                onClick={() => void runVideo()}
              >
                {videoBusy ? "Exporting…" : "Export video"}
              </button>
              {videoBusy ? (
                <button type="button" className={styles.action} onClick={cancelVideo}>
                  Cancel
                </button>
              ) : (
                <button
                  type="button"
                  className={styles.action}
                  disabled={Boolean(busy)}
                  onClick={() =>
                    void run("gif", async () => {
                      const ac = new AbortController();
                      abortRef.current = ac;
                      await downloadGif(clampVideoSettings(video, pro), {
                        signal: ac.signal,
                        onProgress: setProgress,
                      });
                    })
                  }
                >
                  {busy === "gif" ? "Saving…" : "GIF"}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Chip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button type="button" className={styles.chip} aria-pressed={pressed} onClick={onClick}>
      {children}
    </button>
  );
}
