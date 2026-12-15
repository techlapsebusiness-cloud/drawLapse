import { Reveal } from "../reveal";

export function LiveDiagrams() {
  return (
    <section className="section" id="live">
      <div className="wrap">
        <p className="kicker">Play live diagram</p>
        <h2>Animated architecture diagrams on the canvas.</h2>
        <p>
          Press <strong>Play live diagram</strong> and watch traffic move. Motion sits on its own live
          layer, separate from committed paper and wet ink, so the drawing stays sharp while the
          system runs.
        </p>
        <p>
          This is how you show data flow in a diagram: the connectors carry the traffic. It is not a
          recording of how you drew.
        </p>
        <Reveal className="grid motion">
          <div className="card">
            <strong>Connectors and arrows</strong>
            <span>
              Glowing flow particles travel the path at about 86 world units per second. Short paths
              get 2 pills; medium 3; long 4. Color matches the stroke. Straight, Curve, and Z routes.
            </span>
          </div>
          <div className="card">
            <strong>Architecture stamps</strong>
            <span>
              Per-kind motion — server blink, queue shuffle, database spin, cache flicker, gateway
              routing dots — not a generic pulse on every card.
            </span>
          </div>
          <div className="card">
            <strong>Provider logos</strong>
            <span>
              Brand-tinted motion on the same live layer: AWS smile travel, Redis bounce, Stripe and
              Postgres marks, Azure pane cycle.
            </span>
          </div>
          <div className="card">
            <strong>Component motion</strong>
            <span>
              Soft elliptical pulse, phase unique per stamp. Animation pauses when the tab is hidden.
            </span>
          </div>
        </Reveal>
        <p>
          <a href="/learn/play-live-diagram">Learn: play a live diagram</a>
          {" · "}
          <a href="/learn/flow-particles">flow particles</a>
        </p>
      </div>
    </section>
  );
}
