import { Reveal } from "../reveal";

export function Sketch() {
  return (
    <section className="section" id="sketch">
      <div className="wrap">
        <p className="kicker">Annotate</p>
        <h2>Mark up a diagram. The ink stays ink.</h2>
        <p>
          drawLapse is a custom canvas engine — not an Excalidraw fork and not a tldraw fork. The pen
          is for review markup: circle a bottleneck, write a question over a tier. It does not convert
          into components.
        </p>
        <Reveal className="grid motion">
          <article className="card">
            <strong>Pressure and tilt</strong>
            <span>
              Pencil uses pressure and tilt. Draw freely — ink is not turned into shapes. Components,
              connectors, and zones are placed from the library.
            </span>
          </article>
        </Reveal>
        <p>
          <a href="/learn/pencil">Learn: pencil</a>
        </p>
      </div>
    </section>
  );
}
