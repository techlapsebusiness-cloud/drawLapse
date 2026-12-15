import { useEffect, useState, type CSSProperties } from "react";
import { readSessionHealth, sessionBudgetNotes, type SessionHealth } from "./sessionHealth";

const style: CSSProperties = {
  position: "fixed",
  top: 10,
  left: 10,
  zIndex: 40,
  pointerEvents: "none",
  font: "11px ui-monospace, SFMono-Regular, Menlo, monospace",
  color: "#c8c3b8",
  background: "rgba(18, 17, 15, 0.72)",
  border: "1px solid rgba(255,255,255,0.08)",
  borderRadius: 8,
  padding: "8px 10px",
  lineHeight: 1.45,
  maxWidth: 280,
};

export function PerfHud() {
  const [health, setHealth] = useState<SessionHealth | null>(null);

  useEffect(() => {
    let id = 0;
    const tick = (): void => {
      setHealth(readSessionHealth());
      id = window.setTimeout(tick, 500);
    };
    tick();
    return () => window.clearTimeout(id);
  }, []);

  if (!health) return null;
  const notes = sessionBudgetNotes(health);
  const heap = health.heapMb !== null ? `${health.heapMb.toFixed(0)}MB` : "—";
  return (
    <div style={style} data-perf-hud="">
      <div>
        rAF {health.sleeping ? "sleep" : "run"} {health.lastFrameMs.toFixed(1)}ms
        {health.hidden ? " hidden" : ""}
      </div>
      <div>
        live {health.live ? (health.liveWork ? "on" : "idle") : "off"}
        {health.laser ? " laser" : ""}
      </div>
      <div>
        {health.strokes} ink / {health.points} pts · {health.shapes} shapes · {health.connectors} arrows
      </div>
      <div>
        undo {health.undo}/{health.maxUndo} · save {health.lastSaveMs.toFixed(0)}ms · idb {health.idbOpenCount} · heap {heap}
      </div>
      {notes.map((note) => (
        <div key={note}>{note}</div>
      ))}
    </div>
  );
}
