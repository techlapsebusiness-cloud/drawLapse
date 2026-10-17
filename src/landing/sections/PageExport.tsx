import { Reveal } from "../reveal";

export function PageExport() {
  return (
    <section className="section" id="export">
      <div className="wrap">
        <p className="kicker">Page export</p>
        <h2>Still frames when you need a document.</h2>
        <p>
          Print, PNG, JPEG, and PDF are secondary. The motion story is video replay. Images keep the
          current canvas theme. Print and PDF use a white page. Footer is always included: Made with
          love by Techlapse.
        </p>
        <Reveal className="grid exportGrid">
          <div className="card">
            <strong>Print</strong>
            <span>A4, Letter, Legal, A3, A5</span>
          </div>
          <div className="card">
            <strong>PNG</strong>
            <span>Keeps Night paper</span>
          </div>
          <div className="card">
            <strong>JPEG</strong>
            <span>Keeps Night paper</span>
          </div>
          <div className="card">
            <strong>PDF</strong>
            <span>White page + footer</span>
          </div>
        </Reveal>
        <p>
          <a href="/learn/page-export">Learn: page export</a>
          {" · "}
          <a href="/learn/print-pdf">print and PDF</a>
        </p>
      </div>
    </section>
  );
}
