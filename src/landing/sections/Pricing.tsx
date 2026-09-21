import { useState } from "react";
import { Reveal } from "../reveal";

const MONTHLY = 299;
const ANNUAL = 2999;

export function Pricing() {
  const [annual, setAnnual] = useState(true);

  return (
    <section className="section" id="pricing">
      <div className="wrap">
        <p className="kicker">Pricing</p>
        <h2>Free is the tool. Pro is the output.</h2>
        <p>
          The canvas, stamps, and live motion are free. Video replay encode runs on your machine, so
          Pro pays for longer, cleaner exports — not a server.
        </p>
        <div className="priceToggle" role="group" aria-label="Billing period">
          <button type="button" className="chip" data-on={!annual} onClick={() => setAnnual(false)}>
            Monthly
          </button>
          <button type="button" className="chip" data-on={annual} onClick={() => setAnnual(true)}>
            Annual
          </button>
        </div>
        <Reveal className="priceGrid">
          <article className="priceCard">
            <h3>Free</h3>
            <p className="price">₹0</p>
            <p className="priceNote">No account</p>
            <ul>
              <li>Infinite canvas, sketch, and all 60+ Arch stamps</li>
              <li>Live diagrams on the canvas</li>
              <li>PNG, JPEG, PDF, print</li>
              <li>Local save, JSON files, autosave</li>
              <li>Video replay: 720p, 4s, watermarked</li>
            </ul>
            <a className="btn btnGhost" href="/canvas">
              Open the canvas
            </a>
          </article>
          <article className="priceCard pricePro">
            <p className="priceBadge">Pro output</p>
            <h3>Pro</h3>
            {annual ? (
              <>
                <p className="price">
                  ₹{ANNUAL.toLocaleString("en-IN")}
                  <span> / year</span>
                </p>
                <p className="priceNote">Inclusive of GST · billed annually</p>
              </>
            ) : (
              <>
                <p className="price">
                  ₹{MONTHLY}
                  <span> / month</span>
                </p>
                <p className="priceNote">Inclusive of GST</p>
              </>
            )}
            <ul>
              <li>Everything in Free</li>
              <li>Video replay: 1080p and 1080×1080, up to 8s</li>
              <li>No watermark</li>
              <li>Licence key on this machine — no login</li>
            </ul>
            <a className="btn btnPrimary" href="/#get-pro">
              Get Pro
            </a>
          </article>
        </Reveal>
        <p className="priceKeep">
          If you stop paying, your files stay yours. They are local JSON. The app still opens them.
          Video export returns to the Free limits.
        </p>
      </div>
    </section>
  );
}
