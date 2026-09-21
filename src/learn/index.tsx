import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { initFirebase } from "../firebase";
import { MarketingShell } from "../landing/chrome";
import "../landing/landing.css";

initFirebase();

type LessonCard = {
  title: string;
  slug: string;
  summary: string;
  track: string;
  order: number;
};

const TRACKS = [
  { id: "getting-started", label: "Getting started" },
  { id: "sketch", label: "Sketch" },
  { id: "connectors", label: "Connectors" },
  { id: "architecture", label: "Architecture" },
  { id: "live-replay", label: "Live and replay" },
  { id: "export", label: "Export and files" },
  { id: "extras", label: "Extras" },
] as const;

function readIndex(): LessonCard[] {
  const node = document.getElementById("ic-learn-index");
  if (!node?.textContent) return [];
  try {
    return JSON.parse(node.textContent) as LessonCard[];
  } catch {
    return [];
  }
}

function LearnIndex() {
  const lessons = readIndex() ?? [];
  return (
    <MarketingShell>
      <section className="lessonHead">
        <div className="wrap">
          <p className="kicker">Learn</p>
          <h1>Short lessons. Written first.</h1>
          <p className="lede">
            Demos replay the real canvas. The page still teaches the thing if you skip them.
          </p>
        </div>
      </section>
      <section className="section">
        <div className="wrap learnList">
          {TRACKS.map((track) => {
            const items = lessons.filter((lesson) => lesson.track === track.id);
            if (items.length === 0) return null;
            return (
              <div key={track.id}>
                <h2>{track.label}</h2>
                <ul>
                  {items.map((lesson) => (
                    <li key={lesson.slug}>
                      <a href={`/learn/${lesson.slug}`}>{lesson.title}</a>
                      <p>{lesson.summary}</p>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>
    </MarketingShell>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("root element missing");
createRoot(root).render(
  <StrictMode>
    <LearnIndex />
  </StrictMode>,
);
