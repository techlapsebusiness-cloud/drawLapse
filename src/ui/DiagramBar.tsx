import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { connectPhase, startConnect, subscribeConnect } from "../canvas/connectMode";
import { toScreen, worldPt } from "../canvas/coords";
import { alignSelection, deleteSelection, duplicateSelection, selectedEdge, setEdgeStyle } from "../canvas/diagramAct";
import { diagramChrome, diagramSelection, subscribeDiagram } from "../canvas/diagramSel";
import { liveSession, startPath, stopLive, subscribeLive } from "../canvas/live";
import { findPath } from "../canvas/motion";
import { getScene, subscribeDoc } from "../canvas/doc";
import { editorSession, openEditor, openLabelEditor, subscribeEditor } from "../canvas/editor";
import { pathMidpoint, routeNodes } from "../canvas/route";
import { NODE_H, NODE_W, type EdgeStyle, type Node } from "../canvas/scene";
import { Icon } from "./Icon";
import { DiagramPicker } from "./DiagramPicker";
import { isPickerOpen, setPickerOpen, subscribePicker, setToolbarEl } from "./floatGuard";
import styles from "./shell.module.css";

const GAP = 8;

function nodeBox(nodes: readonly Node[]): { x: number; y: number; w: number; h: number } | null {
  if (nodes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of nodes) {
    minX = Math.min(minX, node.x);
    minY = Math.min(minY, node.y);
    maxX = Math.max(maxX, node.x + NODE_W);
    maxY = Math.max(maxY, node.y + NODE_H);
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/** Floats above a node selection, and below a selected connector. */
export function DiagramBar() {
  const selection = useSyncExternalStore(subscribeDiagram, diagramSelection);
  const chrome = useSyncExternalStore(subscribeDiagram, diagramChrome);
  const editing = useSyncExternalStore(subscribeEditor, () => editorSession() !== null);
  const linking = useSyncExternalStore(subscribeConnect, connectPhase);
  const viewport = useSyncExternalStore(subscribeDoc, () => getScene().viewport);
  const items = useSyncExternalStore(subscribeDoc, () => getScene().items);
  const tracing = useSyncExternalStore(subscribeLive, () => liveSession().kind === "path");
  useSyncExternalStore(subscribeDoc, () => getScene().updatedAt);
  const bar = useRef<HTMLDivElement>(null);
  const [nudge, setNudge] = useState({ x: 0, y: 0 });
  const [picker, setPicker] = useState<"icon" | "kind" | null>(null);

  useLayoutEffect(() => {
    setToolbarEl(bar.current);
    return () => setToolbarEl(null);
  });

  const hidden = editing || chrome.dragging || chrome.marquee || chrome.connecting;
  useLayoutEffect(() => {
    if (hidden || selection.nodes.length !== 1 || selection.edge) {
      setPicker(null);
      setPickerOpen(false);
    }
  }, [hidden, selection.edge, selection.nodes.length]);
  useLayoutEffect(() => {
    setPickerOpen(picker !== null);
  }, [picker]);
  useLayoutEffect(() => {
    return subscribePicker(() => {
      if (!isPickerOpen()) setPicker(null);
    });
  }, []);
  const nodes = selection.nodes.flatMap((id) => {
    const item = items.find((entry) => entry.id === id);
    return item?.type === "node" ? [item] : [];
  });
  const edge = selection.edge ? selectedEdge() : null;
  const from = edge ? items.find((item) => item.id === edge.from) : undefined;
  const to = edge ? items.find((item) => item.id === edge.to) : undefined;
  const mid = from?.type === "node" && to?.type === "node" ? pathMidpoint(routeNodes(from, to, edge!.fromSide, edge!.toSide)) : null;
  const box = nodeBox(nodes);
  const below = edge !== null;
  const anchor = edge
    ? mid
      ? toScreen(worldPt(mid.x, mid.y), viewport)
      : null
    : box
      ? toScreen(worldPt(box.x + box.w / 2, box.y), viewport)
      : null;
  const left = (anchor?.x ?? 0) + nudge.x;
  const top = ((anchor?.y ?? 0) + (below ? GAP : -GAP)) + nudge.y;

  const selectionKey = edge ? edge.id : selection.nodes.join(",");
  useLayoutEffect(() => {
    setNudge({ x: 0, y: 0 });
  }, [selectionKey]);

  useLayoutEffect(() => {
    const el = bar.current;
    const host = el?.offsetParent instanceof HTMLElement ? el.offsetParent : null;
    if (!el || !host) return;
    const bounds = el.getBoundingClientRect();
    const frame = host.getBoundingClientRect();
    let x = nudge.x;
    let y = nudge.y;
    if (bounds.left < frame.left + GAP) x += frame.left + GAP - bounds.left;
    else if (bounds.right > frame.right - GAP) x += frame.right - GAP - bounds.right;
    if (bounds.top < frame.top + GAP) y += frame.top + GAP - bounds.top;
    else if (bounds.bottom > frame.bottom - GAP) y += frame.bottom - GAP - bounds.bottom;
    if (x !== nudge.x || y !== nudge.y) setNudge({ x, y });
  }, [anchor?.x, anchor?.y, below, nudge.x, nudge.y]);

  if (hidden || !anchor) return null;

  const kind = edge ? "edge" : nodes.length > 1 ? "many" : "node";
  const node = nodes[0];

  return (
    <>
    <div
      ref={bar}
      className={styles.diagramBar}
      style={{ left, top, transform: below ? "translateX(-50%)" : "translate(-50%, -100%)" }}
      role="toolbar"
      aria-label="Selection"
      onPointerDown={(event) => event.stopPropagation()}
    >
      {kind === "node" && node && (
        <>
          <button type="button" className={styles.btn} aria-label="Rename" onClick={() => openEditor(node.id, "title")}>
            <Icon name="text" />
          </button>
          <button
            type="button"
            className={styles.btn}
            aria-label="Icon"
            aria-pressed={picker === "icon"}
            onClick={() => setPicker((open) => (open === "icon" ? null : "icon"))}
          >
            <Icon name="image" />
          </button>
          <button
            type="button"
            className={styles.btn}
            aria-label="Kind"
            aria-pressed={picker === "kind"}
            onClick={() => setPicker((open) => (open === "kind" ? null : "kind"))}
          >
            <Icon name="component" />
          </button>
          <span className={styles.diagramRule} />
          <button
            type="button"
            className={styles.btn}
            aria-label="Connect"
            aria-pressed={linking?.from === node.id}
            onClick={() => startConnect(node.id)}
          >
            <Icon name="arrow" />
          </button>
          <button type="button" className={styles.btn} aria-label="Duplicate" onClick={() => duplicateSelection()}>
            <Icon name="copy" />
          </button>
          <span className={styles.diagramRule} />
          <button type="button" className={styles.btn} aria-label="Delete" onClick={() => deleteSelection()}>
            <Icon name="delete" />
          </button>
        </>
      )}
      {kind === "many" && (
        <>
          {selection.nodes.length === 2 ? (
            <button
              type="button"
              className={styles.btn}
              aria-pressed={tracing}
              disabled={!findPath(items, selection.nodes[0]!, selection.nodes[1]!)}
              onClick={() => {
                if (tracing) stopLive();
                else startPath(selection.nodes[0]!, selection.nodes[1]!);
              }}
            >
              Trace
            </button>
          ) : null}
          <button type="button" className={styles.btn} onClick={() => alignSelection()}>
            Align
          </button>
          <button type="button" className={styles.btn} aria-label="Duplicate" onClick={() => duplicateSelection()}>
            <Icon name="copy" />
          </button>
          <span className={styles.diagramRule} />
          <button type="button" className={styles.btn} aria-label="Delete" onClick={() => deleteSelection()}>
            <Icon name="delete" />
          </button>
        </>
      )}
      {kind === "edge" && edge && (
        <>
          {(["sync", "async", "data"] as const).map((style: EdgeStyle) => (
            <button
              key={style}
              type="button"
              className={styles.btn}
              aria-pressed={edge.style === style}
              onClick={() => setEdgeStyle(style)}
            >
              {style}
            </button>
          ))}
          <span className={styles.diagramRule} />
          <button type="button" className={styles.btn} aria-label="Label" onClick={() => openLabelEditor(edge.id)}>
            <Icon name="text" />
          </button>
          <button type="button" className={styles.btn} aria-label="Delete" onClick={() => deleteSelection()}>
            <Icon name="delete" />
          </button>
        </>
      )}
    </div>
    {picker && node && kind === "node" ? <DiagramPicker which={picker} node={node} /> : null}
    </>
  );
}
