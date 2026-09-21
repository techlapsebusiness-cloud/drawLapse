import { MarketingShell } from "./chrome";
import { ArchStamps } from "./sections/ArchStamps";
import { Compare } from "./sections/Compare";
import { FAQ } from "./sections/FAQ";
import { GetPro } from "./sections/GetPro";
import { Hero } from "./sections/Hero";
import { LiveDiagrams } from "./sections/LiveDiagrams";
import { LocalFirst } from "./sections/LocalFirst";
import { PageExport } from "./sections/PageExport";
import { Pricing } from "./sections/Pricing";
import { Replay } from "./sections/Replay";
import { Roadmap } from "./sections/Roadmap";
import { Sketch } from "./sections/Sketch";
import { UseCases } from "./sections/UseCases";
import { Why } from "./sections/Why";

export function Landing() {
  return (
    <MarketingShell>
      <Hero />
      <Pricing />
      <UseCases />
      <Why />
      <Compare />
      <LiveDiagrams />
      <Replay />
      <ArchStamps />
      <Sketch />
      <PageExport />
      <LocalFirst />
      <Roadmap />
      <GetPro />
      <FAQ />
    </MarketingShell>
  );
}
