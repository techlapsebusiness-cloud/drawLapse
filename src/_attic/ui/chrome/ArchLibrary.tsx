import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { applyStyleToSelection } from "../../engine/selection";
import { ARCH_REGISTRY, ARCH_STAMP_GROUPS, filterArchGroups, searchPlaceholder, type GroupId } from "../../engine/stamps";
import type { StampKind, Tool } from "../../engine/types";
import {
  chipScrollBehavior,
  expandGroup,
  readCollapsedGroups,
  toggleCollapsed,
  writeCollapsedGroups,
} from "./archCollapsed";
import { placeTemplate, placeZone, TEMPLATES, ZONES } from "../../engine/templates";
import { readRecent, recentEpoch, subscribeRecent } from "../arch/recent";
import { useStampGesture } from "../arch/useStampGesture";
import { ArchGlyph } from "./ArchGlyph";
import { useUI, type SheetSnap } from "../store";
import type { Chrome } from "./useChrome";
import styles from "./chrome.module.css";

/** Three columns only when the sheet is at Full, at every class. */
export function archColumns(snap: SheetSnap): 2 | 3 {
  return snap === "full" ? 3 : 2;
}

export function ArchLibrary({
  chrome,
  color,
  tool,
  stamp,
  archGroupFilter,
  setStamp,
  setTool,
  initialQuery = "",
  initialCollapsed,
}: {
  chrome: Chrome;
  color: string;
  tool: Tool;
  stamp: StampKind;
  archGroupFilter: string | null;
  setStamp: (id: StampKind) => void;
  setTool: (tool: Tool) => void;
  initialQuery?: string;
  initialCollapsed?: readonly GroupId[];
}) {
  const cols = archColumns(useUI((s) => s.sheetSnap));
  const [query, setQuery] = useState(initialQuery);
  const [collapsed, setCollapsed] = useState<readonly GroupId[]>(() =>
    initialCollapsed ? [...initialCollapsed] : readCollapsedGroups(),
  );
  const [scrollTo, setScrollTo] = useState<GroupId | null>(null);
  const stickRef = useRef<HTMLDivElement>(null);
  const headers = useRef(new Map<GroupId, HTMLButtonElement>());
  const placeholder = searchPlaceholder(ARCH_REGISTRY);
  const groups = filterArchGroups(query, archGroupFilter);
  const searching = query.trim().length > 0;

  useEffect(() => {
    const node = stickRef.current;
    const parent = node?.parentElement;
    if (!node || !parent) return;
    const apply = (): void => parent.style.setProperty("--arch-stick", `${node.offsetHeight}px`);
    apply();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(apply);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!scrollTo) return;
    headers.current.get(scrollTo)?.scrollIntoView({
      behavior: chipScrollBehavior(Boolean(chrome.reduceMotion)),
      block: "start",
    });
    setScrollTo(null);
  }, [scrollTo, chrome.reduceMotion]);

  const arm = (id: StampKind): void => {
    setStamp(id);
    setTool("stamp");
    applyStyleToSelection({ stamp: id });
  };
  const gesture = useStampGesture({ onTap: arm });
  useSyncExternalStore(subscribeRecent, recentEpoch, recentEpoch);
  const recent = readRecent().slice(0, 3);

  const jumpTo = (id: GroupId): void => {
    setQuery("");
    setCollapsed((current) => {
      const next = expandGroup(current, id);
      writeCollapsedGroups(next);
      return next;
    });
    setScrollTo(id);
  };

  const toggle = (id: GroupId): void => {
    setCollapsed((current) => {
      const next = toggleCollapsed(current, id);
      writeCollapsedGroups(next);
      return next;
    });
  };

  return (
    <div className={styles.archLibrary}>
      <div className={styles.archSticky} ref={stickRef}>
        <div className={styles.archSearchBar}>
          <input
            type="search"
            className={styles.archSearch}
            placeholder={placeholder}
            aria-label={placeholder}
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query ? (
            <button type="button" className={styles.archClear} aria-label="Clear search" onClick={() => setQuery("")}>
              ×
            </button>
          ) : null}
        </div>
        <div className={styles.archChips}>
          {ARCH_STAMP_GROUPS.map((group) => (
            <button
              key={group.id}
              type="button"
              className={styles.archChip}
              data-arch-chip={group.id}
              onClick={() => jumpTo(group.id)}
            >
              {group.label}
            </button>
          ))}
        </div>
        {recent.length > 0 ? (
          <div className={styles.archChips} aria-label="Recent">
            {recent.map((id) => {
              const stamp = ARCH_REGISTRY.find((item) => item.id === id);
              if (!stamp) return null;
              return (
                <button key={id} type="button" className={styles.archChip} onClick={() => arm(id)}>
                  {stamp.name}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
      <p className={styles.hintText}>Click a component, then click once to place it.</p>
      {searching ? null : (
        <>
          <div className={styles.archChips} aria-label="Templates">
            {TEMPLATES.map((item) => (
              <button key={item.id} type="button" className={styles.archChip} onClick={() => placeTemplate(item.id)}>
                {item.name}
              </button>
            ))}
          </div>
          <div className={styles.archChips} aria-label="Zones">
            {ZONES.map((title) => (
              <button key={title} type="button" className={styles.archChip} onClick={() => placeZone(title)}>
                {title}
              </button>
            ))}
          </div>
        </>
      )}
      {searching && groups.length === 0 ? (
        <p className={styles.emptySearch}>
          No component matches <strong>{query.trim()}</strong>. Try a shorter word, or the group name.
        </p>
      ) : (
        groups.map((group) => {
          const expanded = searching || !collapsed.includes(group.id);
          return (
            <div key={group.id} className={styles.group}>
              <button
                type="button"
                id={`arch-group-${group.id}`}
                className={styles.groupHead}
                data-group={group.id}
                aria-expanded={expanded}
                ref={(node) => {
                  if (node) headers.current.set(group.id, node);
                  else headers.current.delete(group.id);
                }}
                onClick={() => toggle(group.id)}
              >
                <svg className={styles.chevron} viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M4 6.2 8 10.2 12 6.2"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                {group.label}
                <span className={styles.groupCount}>{group.items.length}</span>
              </button>
              {expanded ? (
                <div className={styles.stampGrid} data-cols={String(cols)} role="group" aria-label={group.label}>
                  {group.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={styles.stamp}
                      aria-pressed={tool === "stamp" && stamp === item.id}
                      aria-label={item.label}
                      onPointerDown={gesture.down(item.id)}
                      onPointerMove={gesture.move}
                      onPointerUp={gesture.up}
                      onPointerCancel={gesture.up}
                      onClick={(event) => {
                        if (gesture.consumePointerClick()) {
                          event.preventDefault();
                          return;
                        }
                        arm(item.id);
                      }}
                    >
                      <ArchGlyph kind={item.id} color={color} />
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })
      )}
    </div>
  );
}
