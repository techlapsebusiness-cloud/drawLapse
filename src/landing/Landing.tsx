import { MarketingShell } from "./chrome";
import { ConsentBar } from "./ConsentBar";
import { ArchStamps } from "./sections/ArchStamps";
import { FAQ } from "./sections/FAQ";
import { Hero } from "./sections/Hero";
import { LiveDiagrams } from "./sections/LiveDiagrams";
import { LocalFirst } from "./sections/LocalFirst";
import { PageExport } from "./sections/PageExport";
import { Pricing } from "./sections/Pricing";
import { Replay } from "./sections/Replay";
import { Roadmap } from "./sections/Roadmap";
import { Sketch } from "./sections/Sketch";
import { captureLandingParams } from "../analytics";
import { SITE_ORIGIN } from "../site";
import { useEffect } from "react";

const softwareJsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "drawLapse",
  applicationCategory: "DesignApplication",
  operatingSystem: "Web",
  url: `${SITE_ORIGIN}/`,
  offers: [
    { "@type": "Offer", name: "Free", price: "0", priceCurrency: "INR" },
    {
      "@type": "Offer",
      name: "Pro",
      price: "299",
      priceCurrency: "INR",
      description: "₹299 per month inclusive of GST. Annual ₹2,999 inclusive of GST.",
    },
  ],
};

export function Landing() {
  useEffect(() => {
    captureLandingParams();
  }, []);

  return (
    <MarketingShell>
      <Hero />
      <LiveDiagrams />
      <Replay />
      <ArchStamps />
      <Sketch />
      <PageExport />
      <LocalFirst />
      <Pricing />
      <Roadmap />
      <FAQ />
      <ConsentBar />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareJsonLd) }}
      />
    </MarketingShell>
  );
}
