import { useEffect, useMemo, useState } from "react";
import { adminApi, rupees, type Overview, type UserRow } from "./api";

type Page = "overview" | "users" | "subscriptions" | "payments" | "audit";

function route(): { page: Page; userId: string } {
  const hash = window.location.hash.replace(/^#\/?/, "");
  const [page, userId = ""] = hash.split("/");
  if (page === "users" || page === "subscriptions" || page === "payments" || page === "audit") {
    return { page, userId };
  }
  return { page: "overview", userId: "" };
}

export function App() {
  const [admin, setAdmin] = useState<{ email: string } | null>(null);
  const [booting, setBooting] = useState(true);
  const [loc, setLoc] = useState(route);

  useEffect(() => {
    const onHash = (): void => setLoc(route());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    void adminApi
      .me()
      .then((data) => setAdmin(data.admin))
      .catch(() => setAdmin(null))
      .finally(() => setBooting(false));
  }, []);

  if (booting) return <p className="muted" style={{ padding: 40 }}>Loading…</p>;
  if (!admin) return <Login onIn={(email) => setAdmin({ email })} />;

  return (
    <div className="shell">
      <nav>
        <strong>drawLapse admin</strong>
        <Link page="overview" current={loc.page} />
        <Link page="users" current={loc.page} />
        <Link page="subscriptions" current={loc.page} />
        <Link page="payments" current={loc.page} />
        <Link page="audit" current={loc.page} />
        <p className="muted" style={{ margin: "18px 12px 0", fontSize: 12 }}>
          {admin.email}
        </p>
        <button
          className="out"
          type="button"
          onClick={() => {
            void adminApi.logout().finally(() => setAdmin(null));
          }}
        >
          Sign out
        </button>
      </nav>
      <main>
        {loc.page === "overview" ? <OverviewPage /> : null}
        {loc.page === "users" && !loc.userId ? <UsersPage /> : null}
        {loc.page === "users" && loc.userId ? <UserDetail id={loc.userId} /> : null}
        {loc.page === "subscriptions" ? <SubsPage /> : null}
        {loc.page === "payments" ? <PayPage /> : null}
        {loc.page === "audit" ? <AuditPage /> : null}
      </main>
    </div>
  );
}

function Link({ page, current }: { page: Page; current: Page }) {
  return (
    <a href={`#/${page === "overview" ? "" : page}`} aria-current={page === current ? "page" : undefined}>
      {page[0]?.toUpperCase()}
      {page.slice(1)}
    </a>
  );
}

function Login({ onIn }: { onIn: (email: string) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="login">
      <form
        className="card"
        onSubmit={(event) => {
          event.preventDefault();
          setBusy(true);
          setError("");
          void adminApi
            .login(email, password)
            .then((data) => onIn(data.admin.email))
            .catch((err: Error) => setError(err.message))
            .finally(() => setBusy(false));
        }}
      >
        <h1>Admin sign in</h1>
        <p>Email and password. Google canvas accounts cannot open this.</p>
        <label htmlFor="email">Email</label>
        <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
        />
        {error ? <p className="error">{error}</p> : null}
        <button className="primary" type="submit" disabled={busy} style={{ marginTop: 16, width: "100%" }}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}

function OverviewPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    void adminApi
      .overview()
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, []);
  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading…</p>;
  return (
    <>
      <h1>Overview</h1>
      <div className="kpis">
        <Kpi label="Users" value={String(data.users.total)} />
        <Kpi label="New 7d" value={String(data.users.new7)} />
        <Kpi label="New 30d" value={String(data.users.new30)} />
        <Kpi label="Active Pro" value={String(data.subscriptions.active)} />
        <Kpi label="Cancelling" value={String(data.subscriptions.cancelling)} />
        <Kpi label="Past due" value={String(data.subscriptions.pastDue)} />
        <Kpi label="Comps" value={String(data.subscriptions.comps)} />
        <Kpi label="MRR" value={rupees(data.mrrPaise)} />
        <Kpi label="This month" value={rupees(data.revenue.monthPaise)} />
        <Kpi label="All-time" value={rupees(data.revenue.allTimePaise)} />
        <Kpi label="Failed 30d" value={String(data.revenue.failed30)} />
        <Kpi label="Refunds 30d" value={rupees(data.revenue.refunds30Paise)} />
      </div>
    </>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="kpi">
      <span className="muted">{label}</span>
      <b>{value}</b>
    </div>
  );
}

function UsersPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState<UserRow[]>([]);
  const load = useMemo(() => () => adminApi.users(q, status).then((d) => setRows(d.users)), [q, status]);
  useEffect(() => {
    void load().catch(() => setRows([]));
  }, [load]);
  return (
    <>
      <h1>Users</h1>
      <div className="filters">
        <input placeholder="Search email or name" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Any status</option>
          <option value="free">Free</option>
          <option value="active">Active</option>
          <option value="cancelled">Cancelled</option>
          <option value="past_due">Past due</option>
        </select>
      </div>
      <table>
        <thead>
          <tr>
            <th>Email</th>
            <th>Status</th>
            <th>Source</th>
            <th>Last login</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="clickable" onClick={() => { window.location.hash = `#/users/${row.id}`; }}>
              <td>{row.email}</td>
              <td>{row.status}</td>
              <td>{row.source || "—"}</td>
              <td>{fmt(row.lastLoginAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function UserDetail({ id }: { id: string }) {
  const [error, setError] = useState("");
  const [until, setUntil] = useState("");
  const [data, setData] = useState<Awaited<ReturnType<typeof adminApi.user>> | null>(null);
  const reload = (): void => {
    void adminApi
      .user(id)
      .then(setData)
      .catch((err: Error) => setError(err.message));
  };
  useEffect(reload, [id]);
  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading…</p>;
  return (
    <>
      <p>
        <a href="#/users">← Users</a>
      </p>
      <h1>{data.user.email}</h1>
      <p className="muted">
        {data.user.name || "No name"} · {data.license.tier} · period {fmt(data.user.periodEnd)}
      </p>
      <div className="row-actions">
        <input type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
        <button
          type="button"
          onClick={() => {
            if (!until) return;
            void adminApi.comp(id, until).then(reload);
          }}
        >
          Grant complimentary Pro
        </button>
        <button type="button" onClick={() => void adminApi.cancel(id).then(reload)}>
          Cancel subscription
        </button>
      </div>
      <h2>Payments</h2>
      <table>
        <thead>
          <tr>
            <th>When</th>
            <th>Amount</th>
            <th>Status</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {data.payments.map((pay) => (
            <tr key={pay.id}>
              <td>{fmt(pay.created_at)}</td>
              <td>{rupees(pay.amount)}</td>
              <td>{pay.status}</td>
              <td>
                {pay.status === "captured" ? (
                  <button type="button" onClick={() => void adminApi.refund(pay.id).then(reload)}>
                    Refund
                  </button>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function SubsPage() {
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  useEffect(() => {
    void adminApi.subscriptions(status).then((d) => setRows(d.subscriptions));
  }, [status]);
  return (
    <>
      <h1>Subscriptions</h1>
      <div className="filters">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Any</option>
          <option value="free">Free</option>
          <option value="active">Active</option>
          <option value="cancelled">Cancelled</option>
          <option value="past_due">Past due</option>
        </select>
      </div>
      <table>
        <thead>
          <tr>
            <th>Email</th>
            <th>Status</th>
            <th>Source</th>
            <th>Period end</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={String(row.id)}>
              <td>{String(row.email)}</td>
              <td>{String(row.status)}</td>
              <td>{String(row.source)}</td>
              <td>{fmt(row.current_period_end as string)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function PayPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [rows, setRows] = useState<Array<{ id: number; email: string; amount: number; status: string; created_at: string }>>(
    [],
  );
  useEffect(() => {
    void adminApi.payments(from, to).then((d) => setRows(d.payments));
  }, [from, to]);
  return (
    <>
      <h1>Payments</h1>
      <div className="filters">
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
      <table>
        <thead>
          <tr>
            <th>When</th>
            <th>Email</th>
            <th>Amount</th>
            <th>Status</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>{fmt(row.created_at)}</td>
              <td>{row.email}</td>
              <td>{rupees(row.amount)}</td>
              <td>{row.status}</td>
              <td>
                {row.status === "captured" ? (
                  <button type="button" onClick={() => void adminApi.refund(row.id).then(() => adminApi.payments(from, to).then((d) => setRows(d.payments)))}>
                    Refund
                  </button>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function AuditPage() {
  const [rows, setRows] = useState<Array<{ id: number; action: string; admin_email: string; target_user_id: number | null; created_at: string }>>([]);
  useEffect(() => {
    void adminApi.audit().then((d) => setRows(d.events));
  }, []);
  return (
    <>
      <h1>Audit</h1>
      <table>
        <thead>
          <tr>
            <th>When</th>
            <th>Admin</th>
            <th>Action</th>
            <th>User</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>{fmt(row.created_at)}</td>
              <td>{row.admin_email}</td>
              <td>{row.action}</td>
              <td>{row.target_user_id ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function fmt(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : String(value);
}
