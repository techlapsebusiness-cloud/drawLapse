import { useLayoutEffect, useRef, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from "react";
import { toScreen, worldPt } from "../canvas/coords";
import { getScene, subscribeDoc } from "../canvas/doc";
import {
  commitEditor,
  editorSession,
  revertEditor,
  setEditorField,
  setEditorLabel,
  setEditorText,
  subscribeEditor,
} from "../canvas/editor";
import { pathMidpoint, routeNodes } from "../canvas/route";
import { NODE_W, type Edge, type Node } from "../canvas/scene";
import styles from "./shell.module.css";

const LABEL_W = 160;

function edgeAnchor(edge: Edge): { x: number; y: number } | null {
  const items = getScene().items;
  const a = items.find((item) => item.id === edge.from);
  const b = items.find((item) => item.id === edge.to);
  if (a?.type !== "node" || b?.type !== "node") return null;
  return pathMidpoint(routeNodes(a, b, edge.fromSide, edge.toSide));
}

/** Title and detail over a node, or the label over a connector. */
export function NodeEditor() {
  const session = useSyncExternalStore(subscribeEditor, editorSession);
  const viewport = useSyncExternalStore(subscribeDoc, () => getScene().viewport);
  const target = useSyncExternalStore(subscribeDoc, () => {
    if (!session) return null;
    const item = getScene().items.find((entry) => entry.id === session.id);
    if (session.kind === "node") return item?.type === "node" ? item : null;
    return item?.type === "edge" ? item : null;
  });
  const box = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const detailRef = useRef<HTMLInputElement>(null);
  const labelRef = useRef<HTMLInputElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);

  const canvasWet = (): HTMLCanvasElement | null => {
    const host = document.querySelector("[data-canvas]");
    const canvases = host?.querySelectorAll("canvas");
    return canvases && canvases.length > 0 ? canvases[canvases.length - 1]! : null;
  };

  const sendCanvas = (
    type: string,
    point: { clientX: number; clientY: number; pointerId: number; pointerType: string },
    buttons: number,
  ): void => {
    const wet = canvasWet();
    if (!wet) return;
    wet.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: point.clientX,
        clientY: point.clientY,
        pointerId: point.pointerId,
        pointerType: point.pointerType,
        button: 0,
        buttons,
      }),
    );
  };

  const onEditorDown = (event: ReactPointerEvent<HTMLFormElement>): void => {
    if (session?.kind !== "node" || event.button !== 0) return;
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onEditorMove = (event: ReactPointerEvent<HTMLFormElement>): void => {
    const g = drag.current;
    if (!g || g.id !== event.pointerId) return;
    if (!g.moved && Math.hypot(event.clientX - g.x, event.clientY - g.y) < 4) return;
    if (!g.moved) {
      g.moved = true;
      commitEditor();
      sendCanvas("pointerdown", { clientX: g.x, clientY: g.y, pointerId: event.pointerId, pointerType: event.pointerType }, 1);
    }
    sendCanvas("pointermove", event, 1);
  };

  const onEditorUp = (event: ReactPointerEvent<HTMLFormElement>): void => {
    const g = drag.current;
    if (!g || g.id !== event.pointerId) return;
    drag.current = null;
    if (g.moved) sendCanvas("pointerup", event, 0);
  };

  const focusField = session?.kind === "node" ? session.field : "label";
  useLayoutEffect(() => {
    if (!session) return;
    const input = session.kind === "edge" ? labelRef.current : session.field === "title" ? titleRef.current : detailRef.current;
    input?.focus();
    input?.select();
  }, [session?.id, session?.kind, focusField]);

  useLayoutEffect(() => {
    if (!session) return;
    const onDown = (event: PointerEvent): void => {
      const targetEl = event.target;
      if (targetEl instanceof Node && box.current?.contains(targetEl)) return;
      commitEditor();
    };
    window.addEventListener("pointerdown", onDown, true);
    return () => window.removeEventListener("pointerdown", onDown, true);
  }, [session?.id]);

  if (!session || !target) return null;

  const onKey = (event: React.KeyboardEvent): void => {
    if (event.key === "Enter") {
      event.preventDefault();
      commitEditor();
      document.querySelector<HTMLElement>("[data-canvas]")?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      revertEditor();
    } else if (event.key === "Tab" && session.kind === "node") {
      event.preventDefault();
      const next = session.field === "title" ? "detail" : "title";
      setEditorField(next);
    }
  };

  if (session.kind === "edge" && target.type === "edge") {
    const mid = edgeAnchor(target);
    if (!mid) return null;
    const screen = toScreen(worldPt(mid.x, mid.y), viewport);
    return (
      <form
        ref={box}
        className={styles.editor}
        style={{ left: screen.x - LABEL_W / 2, top: screen.y - 14, width: LABEL_W }}
        role="dialog"
        aria-label="Edit label"
        onKeyDown={onKey}
        onSubmit={(event) => event.preventDefault()}
      >
        <input
          ref={labelRef}
          className={styles.editorLabel}
          aria-label="Label"
          value={session.label}
          onChange={(event) => setEditorLabel(event.target.value)}
        />
      </form>
    );
  }

  if (session.kind !== "node" || target.type !== "node") return null;
  const node: Node = target;
  const screen = toScreen(worldPt(node.x, node.y), viewport);
  const width = Math.max(NODE_W * viewport.zoom, 160);
  return (
    <form
      ref={box}
      className={styles.editor}
      style={{ left: screen.x, top: screen.y, width }}
      role="dialog"
      aria-label="Edit node"
      onKeyDown={onKey}
      onPointerDown={onEditorDown}
      onPointerMove={onEditorMove}
      onPointerUp={onEditorUp}
      onPointerCancel={onEditorUp}
      onSubmit={(event) => event.preventDefault()}
    >
      <input
        ref={titleRef}
        className={styles.editorTitle}
        aria-label="Title"
        value={session.title}
        onChange={(event) => setEditorText("title", event.target.value)}
      />
      <input
        ref={detailRef}
        className={styles.editorDetail}
        aria-label="Detail"
        value={session.detail}
        onChange={(event) => setEditorText("detail", event.target.value)}
      />
    </form>
  );
}
