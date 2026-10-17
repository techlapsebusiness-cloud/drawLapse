import { Reveal } from "../reveal";

export function Replay() {
  return (
    <section className="section" id="replay">
      <div className="wrap">
        <p className="kicker">Replay</p>
        <h2>Export an architecture diagram as a looping video.</h2>
        <p>
          Replay is how the live diagram leaves the machine. <strong>Export &amp; print → Video</strong>{" "}
          records the same live renderer frame-by-frame and downloads a short loop — for a deck, a
          README, or a design review. Encoding happens in the browser. No screen recording.
        </p>
        <Reveal className="grid motion">
          <article className="card">
            <strong>A short loop of the live diagram</strong>
            <span>
              Arrows, stamps, and architecture logos stay in motion. 4 s, 6 s, or 8 s · 30 fps ·
              1280×720, 1920×1080, or 1080×1080.
            </span>
          </article>
          <article className="card">
            <strong>Encoded on this machine</strong>
            <span>
              MP4 or WebM in the browser. Free is 720p, 4 seconds, watermarked. Pro is 1080p and
              1080×1080, up to 8 seconds, no watermark.
            </span>
          </article>
          <article className="card">
            <strong>What replay is not</strong>
            <span>
              Not a stroke-by-stroke drawing playback, a timeline editor, or hosted video. The file
              is a loop of the live layer.
            </span>
          </article>
        </Reveal>
        <p>
          <a href="/learn/export-replay">Learn: export a replay</a>
          {" · "}
          <a href="/learn/what-replay-is-not">what replay is not</a>
        </p>
      </div>
    </section>
  );
}
