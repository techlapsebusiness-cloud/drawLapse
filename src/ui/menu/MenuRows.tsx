import { isDocDirty } from "../../engine/persist";
import { MenuGlyph } from "./glyphs";
import { runMenuAction, shortcutLabel } from "./actions";
import type { MenuContext, MenuRow } from "./moreMenu";
import { MORE_MENU, visibleRows } from "./moreMenu";
import { SwitchTrack } from "./Switch";
import styles from "./menu.module.css";

export function MenuRows({
  ctx,
  onToggleRadial,
  onActivate,
  items,
}: {
  ctx: MenuContext;
  onToggleRadial: () => void;
  onActivate?: () => void;
  items?: MenuRow[];
}) {
  const rows = items ?? visibleRows(MORE_MENU, ctx);
  const dirty = isDocDirty();

  return (
    <>
      {rows.map((row, index) => {
        if (row.kind === "section") {
          return (
            <p key={`s-${row.label}-${index}`} className={styles.section}>
              {row.label}
            </p>
          );
        }
        if (row.kind === "divider") return <hr key={`d-${index}`} />;
        if (row.kind === "toggle") {
          const on = row.value(ctx);
          return (
            <div
              key={row.id}
              className={styles.row}
              role="switch"
              aria-checked={on}
              tabIndex={0}
              onClick={() => {
                onToggleRadial();
                onActivate?.();
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onToggleRadial();
                  onActivate?.();
                }
              }}
            >
              <MenuGlyph id={row.icon} />
              <span className={styles.copy}>
                {row.label}
                <span className={styles.sub}>{row.sublabel}</span>
              </span>
              <SwitchTrack on={on} />
            </div>
          );
        }
        const enabled = row.enabled ? row.enabled(ctx) : true;
        const shortcut = shortcutLabel(row.shortcut);
        const label = row.badge === "dirty" && dirty ? `${row.label} •` : row.label;
        return (
          <button
            key={row.id}
            type="button"
            className={styles.row}
            role="menuitem"
            aria-disabled={!enabled}
            aria-keyshortcuts={shortcut}
            tabIndex={0}
            onClick={() => {
              if (!enabled) return;
              runMenuAction(row.id);
              onActivate?.();
            }}
          >
            <MenuGlyph id={row.icon} />
            <span className={styles.copy}>{label}</span>
            {shortcut ? (
              <span className={styles.shortcut} aria-hidden="true">
                {shortcut}
              </span>
            ) : null}
          </button>
        );
      })}
    </>
  );
}

export function rowsFor(ctx: MenuContext): MenuRow[] {
  return visibleRows(MORE_MENU, ctx);
}
