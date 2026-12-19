import { useEffect, useRef, useState, type ReactNode } from "react";
import { currentUser, getIdToken, signInWithGoogle, signOutUser, subscribeAuth } from "../auth";
import { cancelSubscribe, deleteAccount } from "../api";
import { backgroundFor } from "../canvas/background";
import {
  createCanvas,
  deleteCanvas,
  duplicateCanvas,
  listCanvases,
  listTrash,
  loadCanvas,
  loadThumb,
  renameCanvas,
  restoreCanvas,
  softDeleteCanvas,
  touchCanvas,
  type CanvasSummary,
} from "../canvas/persist";
import { atFreeLimit, editableIds, liveRows, quotaLabel, FREE_LIMIT } from "../canvas/quota";
import { zipStore } from "../canvas/zip";
import { commitName, defaultCanvasName, emptyScene, serializeScene, type Scene } from "../canvas/scene";
import { sceneIsEmpty } from "../canvas/export";
import { editorPath } from "../routes";
import { openProSubscription } from "../checkout";
import { checkoutReady } from "../license";
import { setActivating, watchPayments, type PaymentRow } from "../plan";
import { listShares, renameSharesForCanvas, revokeAllShares, revokeShare, revokeSharesForCanvas, type ShareRecord } from "../share/cloud";
import { BACKGROUNDS, FINGER_DRAWS, THEME_INK, THEME_PAPER, THEMES, type Theme } from "./settings";
import { useUI } from "./store";
import { usePlan } from "./usePlan";
import { Icon } from "./Icon";
import { ExportSheet } from "./ExportSheet";
import { ShareSheet } from "./ShareSheet";
import { relativeTime } from "./relative";
import shell from "./shell.module.css";
import styles from "./dashboard.module.css";

type View = "canvases" | "plan" | "settings";

function viewFromUrl(): View {
  const view = new URLSearchParams(location.search).get("view");
  return view === "plan" || view === "settings" ? view : "canvases";
}

export function Dashboard() {
  const theme = useUI((s) => s.theme);
  const plan = usePlan();
  const [view, setView] = useState<View>(viewFromUrl);
  const [rows, setRows] = useState<CanvasSummary[]>([]);
  const [trash, setTrash] = useState<CanvasSummary[]>([]);
  const [query, setQuery] = useState("");
  const [paywall, setPaywall] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [userTick, setUserTick] = useState(0);
  const user = currentUser();

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => subscribeAuth(() => setUserTick((n) => n + 1)), []);

  const refresh = (): void => {
    void listCanvases().then(setRows);
    void listTrash().then(setTrash);
  };

  useEffect(refresh, []);

  const go = (next: View): void => {
    setView(next);
    const url = next === "canvases" ? "/" : `/?view=${next}`;
    history.replaceState(null, "", url);
  };

  const live = liveRows(rows);
  const shown = live.filter((row) => row.name.toLowerCase().includes(query.trim().toLowerCase()));
  const editable = editableIds(rows, plan.pro);

  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <a className={styles.mark} href="/" aria-label="drawLapse">
          <img src="/favicon.svg" alt="" />
        </a>
        {view === "canvases" && live.length > 12 ? (
          <input className={styles.search} value={query} placeholder="Search" aria-label="Search canvases" onChange={(e) => setQuery(e.target.value)} />
        ) : (
          <span className={styles.grow} />
        )}
        <span className={styles.badge}>{plan.activating ? "Activating…" : plan.pro ? "Pro" : "Free"}</span>
        <AccountMenu
          open={accountOpen}
          setOpen={setAccountOpen}
          userTick={userTick}
          onPlan={() => go("plan")}
          onSettings={() => go("settings")}
        />
      </header>
      <nav className={styles.rail} aria-label="Dashboard">
        <RailBtn label="Canvases" icon="docs" pressed={view === "canvases"} onClick={() => go("canvases")} />
        <RailBtn label="Plan" icon="account" pressed={view === "plan"} onClick={() => go("plan")} />
        <RailBtn label="Settings" icon="settings" pressed={view === "settings"} onClick={() => go("settings")} />
      </nav>
      <main className={styles.main}>
        {plan.doc?.status === "past_due" && plan.pro ? (
          <p className={styles.banner}>
            The last charge failed. Pro stays on until the period ends.{" "}
            <button type="button" className={shell.btn} onClick={() => go("plan")}>
              Update payment
            </button>
          </p>
        ) : null}
        {view === "canvases" ? (
          <Canvases
            rows={shown}
            all={rows}
            editable={editable}
            pro={plan.pro}
            query={query}
            onChanged={refresh}
            onPaywall={() => setPaywall(true)}
          />
        ) : null}
        {view === "plan" ? <PlanPage pro={plan.pro} activating={plan.activating} onPaywall={() => setPaywall(true)} /> : null}
        {view === "settings" ? <SettingsPage trash={trash} onChanged={refresh} /> : null}
      </main>
      {paywall ? <Paywall signedIn={user !== null} onClose={() => setPaywall(false)} /> : null}
    </div>
  );
}

function RailBtn({ label, icon, pressed, onClick }: { label: string; icon: "docs" | "account" | "settings"; pressed: boolean; onClick: () => void }) {
  return (
    <button type="button" className={shell.cell} aria-label={label} title={label} aria-pressed={pressed} onClick={onClick}>
      <Icon name={icon} />
    </button>
  );
}

function AccountMenu({
  open,
  setOpen,
  userTick,
  onPlan,
  onSettings,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  userTick: number;
  onPlan: () => void;
  onSettings: () => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const user = currentUser();
  const plan = usePlan();
  void userTick;

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent): void => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open, setOpen]);

  if (!user) {
    return (
      <button type="button" className={shell.btn} onClick={() => void signInWithGoogle()}>
        Sign in with Google
      </button>
    );
  }

  const initials = (user.displayName || user.email || "?").slice(0, 1).toUpperCase();
  return (
    <div className={styles.account} ref={wrap}>
      <button type="button" className={shell.btn} aria-label="Account" aria-expanded={open} onClick={() => setOpen(!open)}>
        {user.photoURL ? <img src={user.photoURL} alt="" width={22} height={22} /> : initials}
      </button>
      {open ? (
        <div className={styles.menu} role="menu">
          <p>{user.displayName || "Signed in"}</p>
          <span>{user.email}</span>
          <span>{plan.pro ? "Pro" : "Free"}</span>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); onPlan(); }}>
            Plan & billing
          </button>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); onSettings(); }}>
            Settings
          </button>
          <button type="button" role="menuitem" onClick={() => void signOutUser()}>
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}

function Canvases({
  rows,
  all,
  editable,
  pro,
  query,
  onChanged,
  onPaywall,
}: {
  rows: CanvasSummary[];
  all: CanvasSummary[];
  editable: Set<string>;
  pro: boolean;
  query: string;
  onChanged: () => void;
  onPaywall: () => void;
}) {
  const used = liveRows(all).length;
  const full = atFreeLimit(all, pro);
  const [exportScene, setExportScene] = useState<{ id: string; scene: Scene } | null>(null);
  const [shareScene, setShareScene] = useState<{ id: string; scene: Scene } | null>(null);

  const create = (): void => {
    if (full) {
      onPaywall();
      return;
    }
    const now = Date.now();
    const scene = emptyScene(now);
    scene.name = defaultCanvasName(now);
    void createCanvas(scene).then((id) => location.assign(editorPath(id)));
  };

  return (
    <>
      <div className={styles.head}>
        <h1>Canvases</h1>
        <span className={styles.grow} />
        <button type="button" className={shell.btn} aria-disabled={full || undefined} onClick={create}>
          New canvas
        </button>
      </div>
      {used > 0 ? (
        <div className={styles.quota}>
          <p>{quotaLabel(used, pro)}</p>
          {pro ? null : (
            <div className={styles.bar} data-full={used >= FREE_LIMIT || undefined} aria-hidden="true">
              <span style={{ width: `${Math.min(100, (used / FREE_LIMIT) * 100)}%` }} />
            </div>
          )}
        </div>
      ) : null}
      {used === 0 ? (
        <div className={styles.empty}>
          <p>No canvases yet.</p>
          <button type="button" className={shell.btn} onClick={create}>
            New canvas
          </button>
        </div>
      ) : (
        <div className={styles.grid}>
          {rows.map((row) => (
            <Card
              key={row.id}
              row={row}
              locked={!editable.has(row.id)}
              duplicateOff={full}
              pro={pro}
              onChanged={onChanged}
              onExport={(scene) => setExportScene({ id: row.id, scene })}
              onShare={(scene) => setShareScene({ id: row.id, scene })}
            />
          ))}
        </div>
      )}
      {query && rows.length === 0 && used > 0 ? <p className={styles.note}>No canvases match that name.</p> : null}
      {exportScene ? <ExportSheet scene={exportScene.scene} onClose={() => setExportScene(null)} /> : null}
      {shareScene ? <ShareSheet canvasId={shareScene.id} scene={shareScene.scene} onClose={() => setShareScene(null)} /> : null}
    </>
  );
}

function Card({
  row,
  locked,
  duplicateOff,
  pro,
  onChanged,
  onExport,
  onShare,
}: {
  row: CanvasSummary;
  locked: boolean;
  duplicateOff: boolean;
  pro: boolean;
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
  const menuWrap = useRef<HTMLElement>(null);
  const href = editorPath(row.id);

  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent): void => {
      if (!menuWrap.current?.contains(e.target as Node)) setMenu(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [menu]);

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

  return (
    <article className={styles.card} ref={menuWrap}>
      {locked ? <span className={styles.lock}>Locked</span> : null}
      <a className={styles.thumb} href={href}>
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
          <a className={styles.title} href={href}>
            {row.name}
          </a>
        )}
        <span className={styles.when}>{relativeTime(row.updatedAt)}</span>
      </div>
      <div className={styles.menuBtn}>
        <button type="button" className={shell.btn} aria-label={`Actions for ${row.name}`} aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
          ⋯
        </button>
      </div>
      {menu ? (
        <div className={styles.cardMenu} role="menu">
          {locked ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenu(false);
                void touchCanvas(row.id).then(onChanged);
              }}
            >
              Make this one editable
            </button>
          ) : (
            <button type="button" role="menuitem" onClick={() => location.assign(href)}>
              Open
            </button>
          )}
          <button type="button" role="menuitem" onClick={() => { setMenu(false); setRenaming(true); setDraft(row.name); }}>
            Rename
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={duplicateOff}
            onClick={() => {
              if (duplicateOff) return;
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
              void loadCanvas(row.id).then((scene) => {
                if (scene && !sceneIsEmpty(scene)) onExport(scene);
              });
            }}
          >
            Export
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!pro}
            onClick={() => {
              if (!pro) return;
              setMenu(false);
              void loadCanvas(row.id).then((scene) => {
                if (scene && !sceneIsEmpty(scene)) onShare(scene);
              });
            }}
          >
            {pro ? "Share" : "Share · Pro"}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenu(false);
              setConfirm(true);
            }}
          >
            Delete
          </button>
        </div>
      ) : null}
      {confirm ? (
        <Dialog title={`Delete ${row.name}?`} onClose={() => setConfirm(false)}>
          <p>
            Delete {row.name}? Any share link for it stops working. The canvas moves to Trash for 30 days.
          </p>
          <button
            type="button"
            className={shell.btn}
            onClick={() => {
              const owner = currentUser();
              void (owner ? revokeSharesForCanvas(owner.uid, row.id) : Promise.resolve())
                .catch(() => undefined)
                .then(() => softDeleteCanvas(row.id))
                .then(() => {
                  setConfirm(false);
                  setMenu(false);
                  onChanged();
                });
            }}
          >
            Move to Trash
          </button>
        </Dialog>
      ) : null}
    </article>
  );

  async function commitRename(): Promise<void> {
    setRenaming(false);
    const scene = await loadCanvas(row.id);
    if (!scene) return;
    const name = commitName(draft, scene.createdAt);
    if (name === scene.name) return;
    await renameCanvas(row.id, name);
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

function PlanPage({ pro, activating, onPaywall }: { pro: boolean; activating: boolean; onPaywall: () => void }) {
  const plan = usePlan();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [links, setLinks] = useState<ShareRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const user = currentUser();

  useEffect(() => {
    if (!user || !pro) return;
    void listShares(user.uid).then(setLinks).catch(() => undefined);
    return watchPayments(user.uid, setPayments);
  }, [pro, user]);

  const cancel = async (): Promise<void> => {
    setBusy(true);
    setError("");
    try {
      const token = await getIdToken();
      if (!token) throw new Error("Sign in first.");
      await cancelSubscribe(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className={styles.head}>
        <h1>Plan</h1>
      </div>
      {activating ? <p className={styles.banner}>Activating…</p> : null}
      <div className={styles.plans}>
        <article className={styles.plan} data-current={!pro || undefined}>
          <h2>Free</h2>
          <p>₹0/month</p>
          <ul>
            <li>2 canvases · every tool and component · PNG export</li>
            <li>✕ share links · ✕ SVG and PDF · ✕ replay video</li>
          </ul>
        </article>
        <article className={styles.plan} data-current={pro || undefined}>
          <h2>Pro</h2>
          <p>₹299/month</p>
          <ul>
            <li>unlimited canvases · every tool · PNG export</li>
            <li>share links with expiry · SVG and PDF · replay video</li>
          </ul>
        </article>
      </div>
      {pro ? (
        <>
          <p className={styles.note}>
            Billed monthly through Razorpay, notified 24 hours before each charge, cancel any time with access to the end of the paid period.
          </p>
          {plan.doc?.currentPeriodEnd ? <p className={styles.note}>Current period ends {new Date(plan.doc.currentPeriodEnd).toLocaleDateString()}.</p> : null}
          {plan.doc?.status === "cancelled" ? <p className={styles.note}>Cancelled. You keep Pro until the period ends.</p> : null}
          {plan.doc?.status !== "cancelled" ? (
            <button type="button" className={shell.btn} disabled={busy} onClick={() => void cancel()}>
              {busy ? "Cancelling…" : "Cancel subscription"}
            </button>
          ) : null}
          {plan.doc?.status === "past_due" ? (
            <p className={styles.note}>The last charge failed. Update the payment method with Razorpay, or cancel and subscribe again. Pro stays on until the period ends.</p>
          ) : null}
          <h2>Billing history</h2>
          {payments.length === 0 ? <p className={styles.note}>Charges appear here after Razorpay confirms them.</p> : null}
          <ul>
            {payments.map((row) => (
              <li key={row.id} className={styles.trashItem}>
                <span>
                  ₹{(row.amount / 100).toFixed(0)} · {row.status}
                  {row.createdAt ? ` · ${new Date(row.createdAt).toLocaleDateString()}` : ""}
                </span>
              </li>
            ))}
          </ul>
          <h2>Active links</h2>
          {links.length === 0 ? <p className={styles.note}>No active links.</p> : null}
          <ul>
            {links.map((link) => (
              <li key={link.id} className={styles.trashItem}>
                <span>{link.name}</span>
                <button type="button" className={shell.btn} onClick={() => void revokeShare(link.id).then(() => setLinks(links.filter((row) => row.id !== link.id)))}>
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <p className={styles.note}>Nothing is deleted. Past two canvases the extras stay on your device and open read only until you upgrade or remove one.</p>
          <button type="button" className={shell.btn} onClick={onPaywall}>
            Upgrade
          </button>
        </>
      )}
      {error ? <p className={shell.errorText}>{error}</p> : null}
    </>
  );
}

function SettingsPage({ trash, onChanged }: { trash: CanvasSummary[]; onChanged: () => void }) {
  const s = useUI();
  const [confirmAccount, setConfirmAccount] = useState(false);
  const [error, setError] = useState("");
  const user = currentUser();

  const exportAll = async (): Promise<void> => {
    const rows = [...(await listCanvases()), ...(await listTrash())];
    const files = [];
    for (const row of rows) {
      const scene = await loadCanvas(row.id);
      if (!scene) continue;
      files.push({ name: `${row.name.replace(/[^\w.-]+/g, "-") || row.id}.json`, data: new TextEncoder().encode(serializeScene(scene)) });
    }
    const packed = zipStore(files);
    const copy = new Uint8Array(packed.byteLength);
    copy.set(packed);
    const blob = new Blob([copy], { type: "application/zip" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "drawlapse-canvases.zip";
    a.click();
    URL.revokeObjectURL(url);
  };

  const removeAccount = async (): Promise<void> => {
    setError("");
    try {
      const token = await getIdToken();
      if (!token || !user) throw new Error("Sign in first.");
      await revokeAllShares(user.uid).catch(() => undefined);
      await deleteAccount(token);
      await signOutUser();
      setConfirmAccount(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the account.");
    }
  };

  return (
    <div className={styles.settings}>
      <div className={styles.head}>
        <h1>Settings</h1>
      </div>
      <section>
        <h2>APPEARANCE</h2>
        <div className={styles.row} role="radiogroup" aria-label="Theme">
          {THEMES.map((item) => (
            <Choice key={item} checked={s.theme === item} label={item === "night" ? "Night" : "Paper"} onPick={() => s.set("theme", item as Theme)} />
          ))}
        </div>
      </section>
      <section>
        <h2>CANVAS DEFAULTS</h2>
        <div className={styles.row} role="radiogroup" aria-label="Background">
          {BACKGROUNDS.map((item) => (
            <Choice key={item} checked={s.bgPattern === item} label={item === "lines" ? "ruled" : item} onPick={() => s.set("bgPattern", item)} />
          ))}
        </div>
      </section>
      <section>
        <h2>INPUT</h2>
        <div className={styles.row} role="radiogroup" aria-label="Finger draws">
          {FINGER_DRAWS.map((item) => (
            <Choice key={item} checked={s.fingerDraws === item} label={item === "on" ? "On" : "Off"} onPick={() => s.set("fingerDraws", item)} />
          ))}
        </div>
      </section>
      <section>
        <h2>DATA</h2>
        <button type="button" className={shell.btn} onClick={() => void exportAll()}>
          Export everything
        </button>
        <h2>Trash · {trash.length} {trash.length === 1 ? "item" : "items"}</h2>
        {trash.length === 0 ? <p className={styles.note}>Trash is empty.</p> : null}
        {trash.map((row) => (
          <div key={row.id} className={styles.trashItem}>
            <span>{row.name}</span>
            <button type="button" className={shell.btn} onClick={() => void restoreCanvas(row.id).then(onChanged)}>
              Restore
            </button>
            <button
              type="button"
              className={shell.btn}
              onClick={() => {
                const owner = currentUser();
                void (owner ? revokeSharesForCanvas(owner.uid, row.id) : Promise.resolve())
                  .catch(() => undefined)
                  .then(() => deleteCanvas(row.id))
                  .then(onChanged);
              }}
            >
              Delete permanently
            </button>
          </div>
        ))}
      </section>
      <section>
        <h2>DANGER</h2>
        <button type="button" className={shell.btn} onClick={() => setConfirmAccount(true)}>
          Delete account
        </button>
      </section>
      {confirmAccount ? (
        <Dialog title="Delete account?" onClose={() => setConfirmAccount(false)}>
          <p>
            This removes the account, the subscription, and share links. Local canvases on this device stay. Export everything first if you want a copy.
          </p>
          {error ? <p className={shell.errorText}>{error}</p> : null}
          <button type="button" className={shell.btn} onClick={() => void removeAccount()}>
            Delete account
          </button>
        </Dialog>
      ) : null}
    </div>
  );
}

function Choice({ checked, label, onPick }: { checked: boolean; label: string; onPick: () => void }) {
  return (
    <button type="button" className={`${shell.cell} ${shell.bigCell}`} aria-pressed={checked} onClick={onPick}>
      {label}
    </button>
  );
}

function Paywall({ signedIn, onClose }: { signedIn: boolean; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const plan = usePlan();

  useEffect(() => {
    if (plan.pro) onClose();
  }, [plan.pro, onClose]);

  const upgrade = async (): Promise<void> => {
    setError("");
    setBusy(true);
    try {
      if (!currentUser()) await signInWithGoogle();
      if (!checkoutReady()) throw new Error("Checkout is not configured.");
      const result = await openProSubscription();
      if (result === "cancelled") setActivating(false);
    } catch (err) {
      setActivating(false);
      setError(err instanceof Error ? err.message : "Checkout failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title="Upgrade to Pro" onClose={onClose}>
      <p>Free keeps two canvases editable. Pro removes that limit, and adds share links, SVG, and PDF.</p>
      {!signedIn ? <p>Sign in with Google to upgrade. A subscription needs an owner.</p> : null}
      {plan.activating ? <p>Activating…</p> : null}
      {error ? <p className={shell.errorText}>{error}</p> : null}
      <button type="button" className={shell.btn} disabled={busy || plan.activating} onClick={() => void upgrade()}>
        {busy ? "Opening checkout…" : signedIn ? "Upgrade" : "Sign in and upgrade"}
      </button>
    </Dialog>
  );
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className={shell.scrim} onPointerDown={onClose}>
      <div className={`${shell.modal} ${shell.sheet} ${styles.dialog}`} role="dialog" aria-label={title} onPointerDown={(e) => e.stopPropagation()}>
        <div className={shell.modalHead}>
          <strong>{title}</strong>
          <button type="button" className={shell.btn} aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
