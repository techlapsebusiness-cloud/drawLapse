import type { PointerEventHandler } from "react";
import type { Tool } from "../../engine/types";
import { ToolIcon } from "../icons";
import styles from "./radial.module.css";

export function Puck({
  tool,
  faded,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onClick,
}: {
  tool: Tool;
  faded: boolean;
  onPointerDown: PointerEventHandler<HTMLElement>;
  onPointerMove: PointerEventHandler<HTMLElement>;
  onPointerUp: PointerEventHandler<HTMLElement>;
  onPointerCancel: PointerEventHandler<HTMLElement>;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.puck}
      aria-label="Floating toolbar"
      data-ic-puck=""
      draggable={false}
      style={{ opacity: faded ? 0.35 : 1, transition: faded ? "opacity 120ms ease" : "opacity 400ms ease" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onClick={onClick}
    >
      <ToolIcon id={tool} />
    </button>
  );
}
