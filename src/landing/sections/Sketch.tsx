import { Reveal } from "../reveal";

export function Sketch() {
  return (
    <section className="section" id="sketch">
      <div className="wrap">
        <p className="kicker">Sketch</p>
        <h2>Ink first. Shapes when you want them.</h2>
        <p>
          drawLapse is a custom canvas engine — not an Excalidraw fork and not a tldraw fork. Sketch
          mode is the whiteboard: pencil, rough shapes, five stamps, and arrows that bind.
        </p>
        <Reveal className="grid motion">
          <article className="card">
            <strong>Pressure and tilt</strong>
            <span>
              Pencil uses pressure and tilt. Draw freely — ink is not turned into shapes while you
              draw. Rough rectangles, circles, diamonds, triangles, cylinders, notes, and frames sit
              beside five sketch stamps: Database, Queue, Person, Cloud, Hex.
            </span>
          </article>
          <article className="card">
            <strong>Recognize after the stroke</strong>
            <span>
              After a stroke commits, a closed loop may become a circle, rectangle, cylinder, or
              polygon. A stroke between two shapes may become a connector. Otherwise it stays
              freehand ink.
            </span>
          </article>
        </Reveal>
        <p>
          <a href="/learn/pencil">Learn: pencil</a>
          {" · "}
          <a href="/learn/stroke-recognition">stroke recognition</a>
        </p>
      </div>
    </section>
  );
}
