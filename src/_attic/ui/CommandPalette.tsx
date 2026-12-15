import { useEffect, useMemo, useRef, useState } from "react";
import { TOOL_SHORTCUTS } from "../shortcuts";
import { runMenuAction } from "./menu/actions";
import { MORE_MENU, type MenuRow } from "./menu/moreMenu";
import { useUI } from "./store";
import styles from "./CommandPalette.module.css";

type Command = { id: string; label: string; hint?: string; run: () => void };

const EXTRA: Command[] = [
  { id: "group", label: "Group selection", hint: "⌘G", run: () => runMenuAction("group") },
  { id: "ungroup", label: "Ungroup selection", hint: "⌘⇧G", run: () => runMenuAction("ungroup") },
  { id: "lock", label: "Lock / unlock", run: () => runMenuAction("lock") },
  { id: "front", label: "Bring to front", run: () => runMenuAction("front") },
  { id: "back", label: "Send to back", run: () => runMenuAction("back") },
  { id: "zoom-fit", label: "Zoom to fit", run: () => runMenuAction("zoom-fit") },
  { id: "zoom-selection", label: "Zoom to selection", hint: "⌘1", run: () => runMenuAction("zoom-selection") },
  { id: "grid", label: "Toggle grid", run: () => runMenuAction("grid") },
  { id: "documents", label: "Documents", run: () => runMenuAction("documents") },
  { id: "steps", label: "Steps panel", run: () => runMenuAction("steps") },
  { id: "minimap", label: "Toggle minimap", run: () => runMenuAction("minimap") },
];

function commandsFromMenu(rows: readonly MenuRow[]): Command[] {
  const out: Command[] = [];
  for (const row of rows) {
    if (row.kind === "action") {
      out.push({
        id: row.id,
        label: row.label,
        hint: row.shortcut,
        run: () => runMenuAction(row.id),
      });
    }
  }
  return out;
}

export function CommandPalette() {
  const open = useUI((s) => s.commandOpen);
  const setOpen = useUI((s) => s.setCommandOpen);
  const setTool = useUI((s) => s.setTool);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const commands = useMemo(() => {
    const tools: Command[] = TOOL_SHORTCUTS.map((tool) => ({
      id: `tool-${tool.id}`,
      label: `Tool · ${tool.label}`,
      hint: tool.hint,
      run: () => {
        setTool(tool.id);
        setOpen(false);
      },
    }));
    return [...commandsFromMenu(MORE_MENU), ...EXTRA, ...tools];
  }, [setOpen, setTool]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands.slice(0, 18);
    return commands.filter((item) => item.label.toLowerCase().includes(q) || item.id.includes(q)).slice(0, 18);
  }, [commands, query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActive(0);
      inputRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  if (!open) return null;
  const current = filtered[active];

  const run = (item: Command): void => {
    item.run();
    setOpen(false);
  };

  return (
    <div className={styles.overlay} role="presentation" onClick={() => setOpen(false)}>
      <div
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="command-title"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((i) => Math.min(filtered.length - 1, i + 1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((i) => Math.max(0, i - 1));
          } else if (event.key === "Enter" && current) {
            event.preventDefault();
            run(current);
          }
        }}
      >
        <h2 id="command-title" className={styles.sr}>
          Command palette
        </h2>
        <input
          ref={inputRef}
          className={styles.input}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search tools and commands"
          aria-label="Search commands"
        />
        <ul className={styles.list} role="listbox">
          {filtered.map((item, index) => (
            <li key={item.id}>
              <button
                type="button"
                className={styles.row}
                aria-selected={index === active}
                onMouseEnter={() => setActive(index)}
                onClick={() => run(item)}
              >
                <span>{item.label}</span>
                {item.hint ? <kbd>{item.hint}</kbd> : null}
              </button>
            </li>
          ))}
          {filtered.length === 0 ? <li className={styles.empty}>No matches</li> : null}
        </ul>
      </div>
    </div>
  );
}
