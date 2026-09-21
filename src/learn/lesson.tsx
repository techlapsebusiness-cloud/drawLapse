import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { initFirebase } from "../firebase";
import { MarketingShell } from "../landing/chrome";
import "../landing/landing.css";
import { LessonDemo, type LessonDemoData } from "./demos/LessonDemo";

initFirebase();

type LessonView = {
  title: string;
  slug: string;
  summary: string;
  trackLabel: string;
  demo: LessonDemoData;
  shortcuts: { keys: string; action: string }[];
  bodyHtml: string;
  next: string;
  nextTitle: string;
};

function readLesson(): LessonView | null {
  const node = document.getElementById("ic-lesson");
  if (!node?.textContent) return null;
  try {
    return JSON.parse(node.textContent) as LessonView;
  } catch {
    return null;
  }
}

function LessonPage() {
  const lesson = readLesson();
  if (!lesson) return <p>Lesson missing.</p>;
  return (
    <MarketingShell>
      <article className="lessonHead">
        <div className="wrap">
          <p className="kicker">{lesson.trackLabel}</p>
          <h1>{lesson.title}</h1>
          <LessonDemo demo={lesson.demo} />
          <div className="lessonBody" dangerouslySetInnerHTML={{ __html: lesson.bodyHtml }} />
          {lesson.shortcuts.length > 0 ? (
            <ul className="keys">
              {lesson.shortcuts.map((row) => (
                <li key={`${row.keys}-${row.action}`}>
                  <kbd>{row.keys}</kbd>
                  {row.action ? <span>{row.action}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
          {lesson.next ? (
            <p className="lessonNext">
              Next: <a href={`/learn/${lesson.next}`}>{lesson.nextTitle || "Continue"}</a>
            </p>
          ) : (
            <p className="lessonNext">
              <a href="/learn">All lessons</a>
            </p>
          )}
        </div>
      </article>
    </MarketingShell>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("root element missing");
createRoot(root).render(
  <StrictMode>
    <LessonPage />
  </StrictMode>,
);
