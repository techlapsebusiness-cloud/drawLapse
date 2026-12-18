import { useEffect, useRef, useState } from "react";
import { backgroundFor } from "../canvas/background";
import { createCanvas, deleteCanvas, duplicateCanvas, listCanvases, loadCanvas, loadThumb, saveCanvas, type CanvasSummary } from "../canvas/persist";
import { currentUser } from "../auth";
import { listShares, renameSharesForCanvas, revokeShare, type ShareRecord } from "../share/cloud";
import { commitName, defaultCanvasName, emptyScene, type Scene } from "../canvas/scene";
import { BACKGROUNDS, THEME_INK, THEME_PAPER, THEMES, type Theme } from "./settings";
import { useUI } from "./store";
import { sceneIsEmpty } from "../canvas/export";
import { ExportSheet } from "./ExportSheet";
import { ShareSheet } from "./ShareSheet";
import { relativeTime } from "./relative";
import shell from "./shell.module.css";
import styles from "./gallery.module.css";

export function Gallery() {
  const theme = useUI((s) => s.theme);
  const [rows, setRows] = useState<CanvasSummary[]>([]);
  const [query, setQuery] = useState("");
  const [making, setMaking] = useState(false);
  const [linksOpen, setLinksOpen] = useState(false);
  const [links, setLinks] = useState<ShareRecord[]>([]);
  const [exportScene, setExportScene] = useState<{ id: string; scene: Scene } | null>(null);
  const [shareScene, setShareScene] = useState<{ id: string; scene: Scene } | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const refresh = (): void => {
    void listCanvases().then(setRows);
  };

  useEffect(refresh, []);

  const shown = rows.filter((row) => row.name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <main className={styles.page}>
      <header className={styles.head}>
        <h1>Canvases</h1>
        <span className={styles.grow} />
        {rows.length > 12 ? (
          <input className={styles.search} value={query} placeholder="Search" aria-label="Search canvases" onChange={(e) => setQuery(e.target.value)} />
        ) : null}
        <button type="button" className={shell.btn} onClick={() => setLinksOpen((v) => !v)}>
          Links
        </button>
        <button type="button" className={shell.btn} onClick={() => setMaking(true)}>
          + New
        </button>
      </header>
      {rows.length === 0 ? (
        <div className={styles.empty}>
          <p>No canvases yet.</p>
          <button type="button" className={shell.btn} onClick={() => setMaking(true)}>
            New Canvas
          </button>
        </div>
      ) : (
        <div className={styles.grid}>
          {shown.map((row) => (
            <Card
              key={row.id}
              row={row}
              onChanged={refresh}
              onExport={(scene) => setExportScene({ id: row.id, scene })}
              onShare={(scene) => setShareScene({ id: row.id, scene })}
            />
          ))}
        </div>
      )}
      {linksOpen ? <LinkList links={links} setLinks={setLinks} /> : null}
      {making ? <NewCanvas onClose={() => setMaking(false)} /> : null}
      {exportScene ? <ExportSheet scene={exportScene.scene} onClose={() => setExportScene(null)} /> : null}
      {shareScene ? <ShareSheet canvasId={shareScene.id} scene={shareScene.scene} onClose={() => setShareScene(null)} /> : null}
    </main>
  );
}

function Card({
  row,
  onChanged,
  onExport,
  onShare,
}: {
  row: CanvasSummary;
  onChanged: () => void;
  onExport: (scene: Scene) => void;
  onShare: (scene: Scene) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(row.name);
  const skipBlur = useRef(false);

  useEffect(() => {
    let dead = false;
    void loadThumb(row.id).then((blob) => {
      if (dead || !blob) return;
      const next = URL.createObjectURL(blob);
      setUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return next;
      });
    });
    return () => {
      dead = true;
    };
  }, [row.id]);

  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  const openScene = async (): Promise<Scene | null> => loadCanvas(row.id);

  return (
    <article className={styles.card}>
      <a className={styles.thumb} href={`/canvas/${row.id}`}>
        {url ? <img src={url} alt="" /> : <Placeholder name={row.name} />}
      </a>
      <div className={styles.meta}>
        {renaming ? (
          <input
            className={shell.field}
            value={draft}
            maxLength={80}
            aria-label="Canvas name"
            autoFocus
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                skipBlur.current = true;
                e.currentTarget.blur();
              }
              if (e.key === "Enter") {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            onBlur={() => {
              if (skipBlur.current) {
                skipBlur.current = false;
                setDraft(row.name);
                setRenaming(false);
                return;
              }
              void commitRename();
            }}
          />
        ) : (
          <a className={`${styles.title}`} href={`/canvas/${row.id}`}>
            {row.name}
          </a>
        )}
        <span className={styles.when}>{relativeTime(row.updatedAt)}</span>
      </div>
      <div className={styles.menu}>
        <button type="button" className={shell.btn} aria-label={`Actions for ${row.name}`} aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
          ···
        </button>
        {menu ? (
          <div className={styles.menuList} role="menu">
            <button type="button" role="menuitem" onClick={() => { setMenu(false); setRenaming(true); setDraft(row.name); }}>
              Rename
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenu(false);
                void duplicateCanvas(row.id).then(() => onChanged());
              }}
            >
              Duplicate
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenu(false);
                void openScene().then((scene) => {
                  if (scene && !sceneIsEmpty(scene)) onExport(scene);
                });
              }}
            >
              Export
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenu(false);
                void openScene().then((scene) => {
                  if (scene && !sceneIsEmpty(scene)) onShare(scene);
                });
              }}
            >
              Share
            </button>
            {confirm ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  void deleteCanvas(row.id).then(() => onChanged());
                }}
              >
                Delete this canvas
              </button>
            ) : (
              <button type="button" role="menuitem" onClick={() => setConfirm(true)}>
                Delete
              </button>
            )}
          </div>
        ) : null}
      </div>
    </article>
  );

  async function commitRename(): Promise<void> {
    setRenaming(false);
    const scene = await loadCanvas(row.id);
    if (!scene) return;
    const name = commitName(draft, scene.createdAt);
    if (name === scene.name) return;
    scene.name = name;
    scene.updatedAt = Date.now();
    await saveCanvas(row.id, scene);
    const user = currentUser();
    if (user) void renameSharesForCanvas(user.uid, row.id, name).catch(() => undefined);
    onChanged();
  }
}

function Placeholder({ name }: { name: string }) {
  const theme = useUI((s) => s.theme);
  const pattern = useUI((s) => s.bgPattern);
  const gap = useUI((s) => s.bgGap);
  const contrast = useUI((s) => s.bgContrast);
  const bg = backgroundFor(pattern, gap, contrast, THEME_INK[theme], { x: 0, y: 0, zoom: 1 });
  return (
    <span style={{ backgroundColor: THEME_PAPER[theme], backgroundImage: bg.image, backgroundSize: bg.size, width: "100%", height: "100%", display: "grid", placeItems: "center", padding: 12, textAlign: "center" }}>
      {name}
    </span>
  );
}

function NewCanvas({ onClose }: { onClose: () => void }) {
  const ui = useUI();
  const [name, setName] = useState(() => defaultCanvasName(Date.now()));
  const [pattern, setPattern] = useState(ui.bgPattern);
  const [theme, setTheme] = useState<Theme>(ui.theme);

  const create = (): void => {
    const now = Date.now();
    const scene = emptyScene(now);
    scene.name = commitName(name, now);
    ui.set("bgPattern", pattern);
    ui.set("theme", theme);
    void createCanvas(scene).then((id) => {
      location.assign(`/canvas/${id}`);
    });
  };

  return (
    <div className={shell.scrim} onPointerDown={onClose}>
      <div className={`${shell.modal} ${shell.sheet}`} role="dialog" aria-label="New canvas" onPointerDown={(e) => e.stopPropagation()}>
        <div className={shell.modalHead}>
          <strong>New canvas</strong>
          <button type="button" className={shell.btn} aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>
        <input className={shell.field} aria-label="Name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        <div className={shell.choiceRow} role="radiogroup" aria-label="Background">
          {BACKGROUNDS.map((item) => (
            <button key={item} type="button" className={shell.choice} aria-pressed={pattern === item} onClick={() => setPattern(item)}>
              {item}
            </button>
          ))}
        </div>
        <div className={shell.choiceRow} role="radiogroup" aria-label="Theme">
          {THEMES.map((item) => (
            <button key={item} type="button" className={shell.choice} aria-pressed={theme === item} onClick={() => setTheme(item)}>
              {item === "night" ? "Night" : "Paper"}
            </button>
          ))}
        </div>
        <button type="button" className={shell.btn} onClick={create}>
          Create
        </button>
      </div>
    </div>
  );
}

function LinkList({ links, setLinks }: { links: ShareRecord[]; setLinks: (rows: ShareRecord[]) => void }) {
  const user = currentUser();
  const [error, setError] = useState(user ? "" : "Sign in to see links you can turn off.");
  useEffect(() => {
    if (!user) return;
    void listShares(user.uid).then(setLinks).catch(() => setError("Could not load links."));
  }, [setLinks, user]);

  return (
    <section className={styles.links}>
      <h2>Active links</h2>
      {error ? <p className={shell.errorText}>{error}</p> : null}
      {links.length === 0 && !error ? <p className={shell.note}>No active links.</p> : null}
      <ul>
        {links.map((link) => (
          <li key={link.id} className={styles.links}>
            <span>{link.name}</span>
            <span className={styles.when}>{link.expiresAt === null ? "no expiry" : new Date(link.expiresAt).toLocaleDateString()}</span>
            <button
              type="button"
              className={shell.btn}
              onClick={() => {
                void revokeShare(link.id).then(() => setLinks(links.filter((row) => row.id !== link.id)));
              }}
            >
              Revoke
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
