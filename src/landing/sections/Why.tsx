import { Reveal } from "../reveal";

const REASONS = [
  {
    title: "The diagram is not a still",
    body: "Press Play live diagram and watch traffic move on its own live layer — drawing stays sharp while the system breathes.",
  },
  {
    title: "Replay leaves the machine",
    body: "Video records the same live renderer frame-by-frame. Arrows, stamps, and logos stay in motion after the app is closed.",
  },
  {
    title: "60+ components, in-canvas",
    body: "Architecture mode is click-to-place. Provider logos are drawn by the engine, not loaded as image files.",
  },
  {
    title: "Ink first",
    body: "Pencil uses pressure and tilt. Draw freely — ink is not turned into shapes.",
  },
  {
    title: "Still frames when you need a document",
    body: "Print, PNG, JPEG, and PDF are secondary. The motion story is video replay.",
  },
  {
    title: "Autosave on this machine",
    body: "Work lands in IndexedDB. A shared link uploads an encrypted copy that we cannot read — the key lives in the link, not on our servers.",
  },
] as const;

export function Why() {
  return (
    <section className="section" id="why">
      <div className="wrap">
        <p className="kicker">Why drawLapse</p>
        <h2>Live diagrams. Looping replay. Local files.</h2>
        <Reveal className="grid whyGrid">
          {REASONS.map((item, index) => (
            <article key={item.title} className="whyCard">
              <span className="whyNum">{String(index + 1).padStart(2, "0")}</span>
              <strong>{item.title}</strong>
              <span>{item.body}</span>
            </article>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
