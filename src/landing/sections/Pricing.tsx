import { CanvasCta } from "../CanvasCta";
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
          The canvas, stamps, and live motion are free. Video replay encodes on your machine, so Pro
          pays for longer, cleaner exports — not a server. Prices inclusive of GST.
        </p>
        <div className="priceToggle" role="group" aria-label="Billing period">
          <button
            type="button"
            className="chip"
            aria-pressed={!annual}
            data-on={!annual}
            onClick={() => setAnnual(false)}
          >
            Monthly
          </button>
          <button
            type="button"
            className="chip"
            aria-pressed={annual}
            data-on={annual}
            onClick={() => setAnnual(true)}
          >
            Annual
          </button>
        </div>
        <Reveal className="priceGrid">
          <article className="priceCard">
            <h3>Free</h3>
            <p className="price">₹0</p>
            <p className="priceNote">Free plan, no card</p>
            <ul>
              <li>Infinite canvas and the component library</li>
              <li>Live diagrams on the canvas</li>
              <li>PNG, JPEG, PDF, print</li>
              <li>JSON files and IndexedDB autosave</li>
              <li>Video replay: 720p, 4s, watermarked</li>
            </ul>
            <CanvasCta className="btn btnGhost">Open the canvas</CanvasCta>
          </article>
          <article className="priceCard">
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
                  ₹{MONTHLY.toLocaleString("en-IN")}
                  <span> / month</span>
                </p>
                <p className="priceNote">Inclusive of GST</p>
              </>
            )}
            <ul>
              <li>Everything in Free</li>
              <li>Video replay: 1080p and 1080×1080, up to 8s</li>
              <li>No watermark</li>
              <li>Google account carries the subscription. Drawings stay on your device. A shared link is encrypted.</li>
            </ul>
            <CanvasCta className="btn btnPrimary">Open the canvas</CanvasCta>
          </article>
        </Reveal>
        <p className="priceKeep">
          If you stop paying, your files stay yours. They are local JSON. The app keeps opening them.
        </p>
      </div>
    </section>
  );
}
