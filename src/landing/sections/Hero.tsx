import { HeroCanvas } from "../HeroCanvas";
import { CanvasCta } from "../CanvasCta";
import { Reveal } from "../reveal";

const POSTER_ALT =
  "Architecture diagram: phone clients through a load balancer and chat gateway to Kafka, Cassandra, and FCM.";

const BENEFITS = [
  {
    title: "Animated data flow",
    body: "Particles travel the connectors at about 86 world units per second. Color matches the stroke.",
  },
  {
    title: "Export as video",
    body: "The same live renderer encodes a looping MP4 or WebM in the browser. No screen recording.",
  },
  {
    title: "60+ Arch stamps",
    body: "Cloud, compute, cache, database, and payments — drawn in-canvas, not loaded as images.",
  },
  {
    title: "On this device",
    body: "Your drawings stay on your device. A shared link uploads an encrypted copy that we cannot read — the key lives in the link itself, not on our servers.",
  },
] as const;

export function Hero() {
  return (
    <header className="hero">
      <div className="wrap heroCopy">
        <p className="kicker">drawLapse</p>
        <h1>Architecture diagrams that move — and export as video.</h1>
        <p className="lede">
          Architecture diagrams that explain themselves. Draw the system, then play it back as a walkthrough your team
          actually watches.
        </p>
        <div className="ctas heroCtas">
          <CanvasCta className="btn btnPrimary">Open the canvas</CanvasCta>
          <a className="btn btnGhost" href="/learn">
            Learn
          </a>
        </div>
        <p className="trust">Your drawings stay on your device. A shared link uploads an encrypted copy that we cannot read.</p>
      </div>
      <div className="wrap">
        <div className="stageGlow">
          <div className="stage">
            <picture>
              <source media="(max-width: 599px)" srcSet="/hero-poster-mobile.webp" type="image/webp" />
              <img
                className="stagePoster"
                src="/hero-poster.webp"
                alt={POSTER_ALT}
                width={960}
                height={540}
                fetchPriority="high"
              />
            </picture>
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
