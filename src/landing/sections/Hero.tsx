import { HeroCanvas } from "../HeroCanvas";
import { Reveal } from "../reveal";

const POSTER_ALT =
  "Architecture diagram: Client to API Gateway to Server to Postgres, with Redis and Stripe.";

const BENEFITS = [
  { title: "Live motion", body: "Particles travel the arrows. Stamps blink, spin, and pulse on a live layer." },
  { title: "Replay as video", body: "Export a looping MP4 of that same motion — no screen recording." },
  { title: "60+ Arch stamps", body: "Cloud, compute, cache, database, and payments — drawn in-canvas." },
  { title: "Local-first", body: "Autosave in this browser. JSON files on disk. No account." },
] as const;

export function Hero() {
  return (
    <header className="hero">
      <div className="wrap heroCopy">
        <p className="kicker">drawLapse</p>
        <h1>Sketch freely. Diagram systems. Watch them move. Replay them as video.</h1>
        <p className="lede">
          An infinite, local-first canvas whose diagrams move — and export as a looping video replay.
        </p>
        <div className="ctas heroCtas">
          <a className="btn btnPrimary" href="/canvas">
            Open the canvas
          </a>
          <a className="btn btnGhost" href="/canvas">
            Export a replay
          </a>
        </div>
        <p className="trust">No account. Saved on this device.</p>
      </div>
      <div className="wrap">
        <div className="stageGlow">
          <div className="stage">
            <img
              className="stagePoster"
              src="/hero-poster.svg"
              alt={POSTER_ALT}
              width={960}
              height={540}
              fetchPriority="high"
            />
            <HeroCanvas />
          </div>
        </div>
        <Reveal className="benefitGrid">
          {BENEFITS.map((item) => (
            <article key={item.title} className="benefitCard">
              <strong>{item.title}</strong>
              <span>{item.body}</span>
            </article>
          ))}
        </Reveal>
      </div>
    </header>
  );
}
