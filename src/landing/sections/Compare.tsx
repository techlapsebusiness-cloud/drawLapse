import { Reveal } from "../reveal";

const ROWS = [
  { label: "Infinite canvas and the component library", free: "Yes", pro: "Yes" },
  { label: "Live diagrams on the canvas", free: "Yes", pro: "Yes" },
  { label: "PNG, JPEG, PDF, print", free: "Yes", pro: "Yes" },
  { label: "Local save, JSON files, autosave", free: "Yes", pro: "Yes" },
  { label: "Video replay", free: "720p, 4s, watermark", pro: "1080p and 1080×1080, up to 8s" },
  { label: "Watermark", free: "On video", pro: "None" },
  { label: "Account", free: "Google sign-in. Drawings stay on your device. Shared links are encrypted.", pro: "Same account carries Pro" },
] as const;

export function Compare() {
  return (
    <section className="section" id="compare">
      <div className="wrap">
        <p className="kicker">Free or Pro</p>
        <h2>The canvas is free. Pro is the output.</h2>
        <p>Video replay encode runs on your machine, so Pro pays for longer, cleaner exports — not a server.</p>
        <Reveal>
          <div className="compareWrap">
            <table className="compare">
              <thead>
                <tr>
                  <th scope="col"> </th>
                  <th scope="col">Free</th>
                  <th scope="col">Pro</th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row) => (
                  <tr key={row.label}>
                    <th scope="row">{row.label}</th>
                    <td>{row.free}</td>
                    <td>{row.pro}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="compareCtas">
            <a className="btn btnGhost" href="/canvas">
              Open the canvas
            </a>
            <a className="btn btnPrimary" href="/#get-pro">
              Get Pro
            </a>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
