import { useEffect } from "react";
import { CanvasCta } from "../landing/CanvasCta";
import { ConsentBar } from "../landing/ConsentBar";
import { SiteFooter } from "../landing/chrome";
import { captureLandingParams } from "../analytics";
import "../landing/landing.css";

type Campaign = {
  slug: string;
  h1: string;
  sub: string;
  cta: string;
  bullets: string[];
  stats: string[];
};

function readCampaign(): Campaign | null {
  const node = document.getElementById("ic-go");
  if (!node?.textContent) return null;
  try {
    return JSON.parse(node.textContent) as Campaign;
  } catch {
    return null;
  }
}

export function GoView() {
  const campaign = readCampaign();
  useEffect(() => {
    captureLandingParams();
  }, []);
  if (!campaign) return <p>Campaign missing.</p>;
  return (
    <div className="page goPage">
      <header className="goWordmark">
        <span>drawLapse</span>
      </header>
      <main className="wrap goMain">
        <h1>{campaign.h1}</h1>
        <p className="lede">{campaign.sub}</p>
        <div className="ctas heroCtas">
          <CanvasCta className="btn btnPrimary">{campaign.cta}</CanvasCta>
        </div>
        <ul className="goBullets">
          {campaign.bullets.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <ul className="goStats">
          {campaign.stats.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <div className="ctas heroCtas">
          <CanvasCta className="btn btnPrimary">{campaign.cta}</CanvasCta>
        </div>
      </main>
      <SiteFooter learn={false} />
      <ConsentBar />
    </div>
  );
}
