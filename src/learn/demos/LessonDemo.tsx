import { LessonVideo } from "../LessonVideo";
import { LiveDemo } from "./LiveDemo";
import { ToolDemo } from "./ToolDemo";

export type LessonDemoData = {
  tier: string;
  trace?: string;
  scene?: string;
  poster: string;
  alt: string;
  video?: string;
  captions?: string;
};

export function LessonDemo({ demo }: { demo: LessonDemoData }) {
  const tier = demo.tier.toUpperCase();
  const showTrace = (tier === "A" || tier.includes("A")) && demo.trace;
  const showLive = (tier === "B" || tier.includes("B")) && demo.scene;
  const showVideo = (tier === "C" || tier.includes("C")) && demo.video;

  return (
    <div className="lessonDemos">
      {showTrace ? <ToolDemo trace={demo.trace!} poster={demo.poster} alt={demo.alt} /> : null}
      {showLive ? <LiveDemo scene={demo.scene!} poster={demo.poster} alt={demo.alt} /> : null}
      {showVideo ? (
        <LessonVideo src={demo.video!} poster={demo.poster} title={demo.alt} captions={demo.captions} />
      ) : null}
      {!showTrace && !showLive && !showVideo ? (
        <div className="toolDemo" role="img" aria-label={demo.alt}>
          <img className="toolDemoPoster" src={demo.poster} alt="" width={720} height={420} />
        </div>
      ) : null}
    </div>
  );
}
