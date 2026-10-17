import type { ReactNode } from "react";
import type { InkLineStyle, Tool } from "../engine/types";
import styles from "./Toolbar.module.css";

const TOOL_ICONS: Record<Tool, string> = {
  select: "M5.1 3.4 5.1 19.2 9.8 14.4 13.4 22.1 16.3 20.8 12.6 13 19.2 13 Z",
  pen: "M15.2 4.3 19.7 8.8 8.4 20.1H3.9v-4.5L15.2 4.3Zm-1.8 1.8 4.5 4.5",
  eraser: "M5.2 14.4 12.3 7.3a2 2 0 0 1 2.8 0l3.6 3.6a2 2 0 0 1 0 2.8L13 19.5H7.4Zm2.2 5.1h11.2",
  hand: "M8 11.2V6.2a1.5 1.5 0 0 1 3 0v5M11 10.5V5.4a1.5 1.5 0 0 1 3 0v5.6M14 11V6.8a1.5 1.5 0 0 1 3 0V15c0 3-2 5.2-5.6 5.2S6 18.2 6 15.2v-3a1.5 1.5 0 0 1 3 0v1",
  circle: "",
  rect: "M5 6.5h14v11H5z",
  triangle: "M12 5 20 19H4z",
  diamond: "M12 3.8 20.2 12 12 20.2 3.8 12z",
  cylinder: "M6 7c0-1.7 2.7-3 6-3s6 1.3 6 3v10c0 1.7-2.7 3-6 3s-6-1.3-6-3zm0 0c0 1.7 2.7 3 6 3s6 1.3 6-3",
  arrow: "M4 12h13m0 0-4-4m4 4-4 4",
  note: "M7 5h8l4 4v10H7zM15 5v4h4",
  text: "M5 7h14M12 7v11",
  frame: "M4 6h16v12H4zM7 3v3M17 3v3M7 18v3M17 18v3",
  stamp: "M12 4 18.5 8 18.5 16 12 20 5.5 16 5.5 8z",
  image: "M4.5 6.5h15v11h-15zM4.5 15.2l4.2-3.6 3 2.4 2.4-2 4.9 4.2M9 10.2a1.4 1.4 0 1 1 0-0.01",
  laser: "M5 19 14.4 7.4m0 0 2.4-2.4a1.5 1.5 0 0 1 2.1 2.1L16.5 9.5M14.4 7.4 16.5 9.5M7.8 16.4l2.2 2.2",
};

function IconSvg({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={styles.smoothIcon}>
      {children}
    </svg>
  );
}

export function StrokeIcon({ dashed }: { dashed: boolean }) {
  return (
    <IconSvg>
      <path
        d="M3 12h18"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeDasharray={dashed ? "3.2 2.8" : undefined}
      />
    </IconSvg>
  );
}

export function LineStyleIcon({ style }: { style: InkLineStyle }) {
  if (style === "dotted") {
    return (
      <IconSvg>
        <circle cx="4.2" cy="12" r="1.35" fill="currentColor" />
        <circle cx="9.4" cy="12" r="1.35" fill="currentColor" />
        <circle cx="14.6" cy="12" r="1.35" fill="currentColor" />
        <circle cx="19.8" cy="12" r="1.35" fill="currentColor" />
      </IconSvg>
    );
  }
  if (style === "dashed") {
    return (
      <IconSvg>
        <path
          d="M3 12h18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeDasharray="3.6 2.8"
        />
      </IconSvg>
    );
  }
  if (style === "zigzag") {
    return (
      <IconSvg>
        <path
          d="M3 12 6.6 7.6 10.2 16.4 13.8 7.6 17.4 16.4 21 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </IconSvg>
    );
  }
  if (style === "wavy") {
    return (
      <IconSvg>
        <path
          d="M3 12c2.4-6 4.2 6 6.6 0s4.2 6 6.6 0 4.2 6 4.8 0"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </IconSvg>
    );
  }
  return (
    <IconSvg>
      <path d="M3 12h18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </IconSvg>
  );
}

export function RouteIcon({ route }: { route: "straight" | "curve" | "z" }) {
  const d =
    route === "straight" ? "M3.5 16.5 16 7.5" : route === "curve" ? "M3.5 16.5c5-11 8 6 13.2-6.2" : "M3.5 8.5h7.2v7h6.8";
  const tip =
    route === "z"
      ? { x: 20.2, y: 15.5, dx: 1, dy: 0 }
      : route === "curve"
        ? { x: 16.7, y: 10.3, dx: 0.85, dy: -0.35 }
        : { x: 16, y: 7.5, dx: 0.85, dy: -0.55 };
  const len = Math.hypot(tip.dx, tip.dy) || 1;
  const ux = tip.dx / len;
  const uy = tip.dy / len;
  const bx = tip.x - ux * 4.2;
  const by = tip.y - uy * 4.2;
  return (
    <IconSvg>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" />
      <path
        d={`M${tip.x} ${tip.y} L${bx - uy * 2.1} ${by + ux * 2.1} L${bx + uy * 2.1} ${by - ux * 2.1} Z`}
        fill="currentColor"
      />
    </IconSvg>
  );
}

export function EndsIcon({ ends }: { ends: "none" | "arrow" | "both" }) {
  return (
    <IconSvg>
      <path d="M6 12h12" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      {ends !== "none" ? (
        <path
          d="M16.2 8.4 21 12l-4.8 3.6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ) : null}
      {ends === "both" ? (
        <path
          d="M7.8 8.4 3 12l4.8 3.6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ) : null}
    </IconSvg>
  );
}

export function SmoothnessIcon({ level }: { level: 0 | 1 | 2 }) {
  const d =
    level === 0
      ? "M2.5 16.5 7 7.5 11.5 16.5 16 7.5 21.5 16.5"
      : level === 1
        ? "M2.5 14.5c4-9 6 9 9 0s5 9 10-1"
        : "M2.5 12.5c3.5-10 6.5-10 9.5 0s6 10 9.5 0";
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={styles.smoothIcon}>
      <path
        d={d}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
        strokeLinecap={level === 0 ? "square" : "round"}
      />
    </svg>
  );
}

export function LassoIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M7 22a5 5 0 0 1-2-4M3.3 14A6.8 6.8 0 0 1 2 10c0-4.4 4.5-8 10-8s10 3.6 10 8-4.5 8-10 8a12 12 0 0 1-5-1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx="5" cy="16" r="2" fill="none" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

export function SelectModeIcon({ mode }: { mode: "box" | "lasso" }) {
  return mode === "lasso" ? <LassoIcon /> : <ToolIcon id="select" />;
}

export function ToolIcon({ id }: { id: Tool }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {id === "circle" ? (
        <circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
      ) : id === "select" ? (
        <path
          d={TOOL_ICONS.select}
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ) : (
        <path
          d={TOOL_ICONS[id]}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

export function PlayIcon({ playing }: { playing: boolean }) {
  if (playing) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="7.2" y="6" width="3.2" height="12" rx="0.8" fill="currentColor" />
        <rect x="13.6" y="6" width="3.2" height="12" rx="0.8" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={styles.playGlyph}>
      <path d="M8.2 5.6v12.8L18.6 12Z" fill="currentColor" />
    </svg>
  );
}

export function UndoIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M8.2 8.2H4v4.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path
        d="M4.6 12.2a8 8 0 1 0 2.3-6.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function RedoIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M15.8 8.2H20v4.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path
        d="M19.4 12.2a8 8 0 1 1-2.3-6.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ToolsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="5" y="5" width="5" height="5" rx="1" fill="currentColor" />
      <rect x="14" y="5" width="5" height="5" rx="1" fill="currentColor" />
      <rect x="5" y="14" width="5" height="5" rx="1" fill="currentColor" />
      <rect x="14" y="14" width="5" height="5" rx="1" fill="currentColor" />
    </svg>
  );
}

export function MoreIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="6.5" cy="12" r="1.5" fill="currentColor" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
      <circle cx="17.5" cy="12" r="1.5" fill="currentColor" />
    </svg>
  );
}
