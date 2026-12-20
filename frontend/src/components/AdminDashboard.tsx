import { useCallback, useEffect, useState, type FormEvent } from "react";

const ADMIN_TOKEN_KEY = "pc_admin_token";

interface WindowStats {
  totalVisits: number;
  uniqueVisitors: number;
  returningVisitors: number;
}

interface AdminStatsPayload {
  generatedAt: string;
  retentionDays: number;
  windows: {
    "24h": WindowStats;
    "7d": WindowStats;
    "30d": WindowStats;
  };
  devices: Array<{ deviceType: string; count: number }>;
  topLocations: Array<{ country: string; city: string; count: number }>;
  attribution: Array<{ source: string; count: number }>;
  events: {
    cvDownloads: number;
    topProjects: Array<{ target: string; count: number }>;
    externalLinks: Array<{ target: string; count: number }>;
    scrollMilestones: Array<{ milestone: string; count: number }>;
  };
  totalPings: number;
  recentPings: Array<{
    id: number;
    created_at: string;
    sender: string | null;
    note: string | null;
  }>;
}

function readStoredToken(): string {
  try {
    return window.sessionStorage.getItem(ADMIN_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export default function AdminDashboard() {
  const [tokenInput, setTokenInput] = useState("");
  const [token, setToken] = useState<string>(readStoredToken);
  const [stats, setStats] = useState<AdminStatsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [digestStatus, setDigestStatus] = useState<string | null>(null);

  const loadStats = useCallback(async (authToken: string) => {
    if (!authToken) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/stats", {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 401) {
        try {
          window.sessionStorage.removeItem(ADMIN_TOKEN_KEY);
        } catch {
          // ignore
        }
        setToken("");
        setStats(null);
        setError("Invalid admin bearer token.");
        return;
      }
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(body.error || `Request failed (${res.status})`);
        return;
      }
      const data = (await res.json()) as AdminStatsPayload;
      setStats(data);
    } catch {
      setError("Network error contacting Mi 9T /api/admin/stats.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) {
      void loadStats(token);
    }
  }, [token, loadStats]);

  function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = tokenInput.trim();
    if (!trimmed) return;
    try {
      window.sessionStorage.setItem(ADMIN_TOKEN_KEY, trimmed);
    } catch {
      // ignore
    }
    setToken(trimmed);
    setTokenInput("");
  }

  function handleSignOut() {
    try {
      window.sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    } catch {
      // ignore
    }
    setToken("");
    setStats(null);
    setError(null);
    setDigestStatus(null);
  }

  async function handleSendDigest() {
    if (!token) return;
    setDigestStatus("Sending digest via Reports Bot…");
    try {
      const res = await fetch("/api/admin/send-digest", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setDigestStatus(body.error || `Failed (${res.status})`);
        return;
      }
      setDigestStatus("Digest sent to Telegram Reports Bot.");
    } catch {
      setDigestStatus("Network error triggering Telegram digest.");
    }
  }

  return (
    <div className="h-full overflow-y-auto bg-[var(--bg-canvas)] text-[var(--text-primary)] px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-wider text-emerald-500">
              Private Telemetry Console
            </p>
            <h1 className="text-xl font-semibold tracking-tight">
              Phone Cloud Admin
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="/"
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Back to Portfolio
            </a>
            {token ? (
              <>
                <button
                  type="button"
                  onClick={() => void loadStats(token)}
                  className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
                >
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={() => void handleSendDigest()}
                  className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 cursor-pointer"
                >
                  Send Test Digest
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Sign Out
                </button>
              </>
            ) : null}
          </div>
        </header>

        {!token ? (
          <form
            onSubmit={handleLogin}
            className="max-w-md rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6 space-y-4"
          >
            <div className="space-y-1">
              <label
                htmlFor="admin-token-input"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                Admin Bearer Token
              </label>
              <p className="text-xs text-[var(--text-muted)]">
                Stored in sessionStorage only for this tab.
              </p>
            </div>
            <input
              id="admin-token-input"
              type="password"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Paste ADMIN_TOKEN"
              className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
            />
            {error ? <p className="text-xs text-rose-500">{error}</p> : null}
            <button
              type="submit"
              className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-500 cursor-pointer"
            >
              Unlock Dashboard
            </button>
          </form>
        ) : null}

        {loading && !stats ? (
          <p className="font-mono text-xs text-[var(--text-muted)]">Loading analytics…</p>
        ) : null}

        {error && token ? (
          <div className="rounded-md border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-400">
            {error}
          </div>
        ) : null}

        {digestStatus ? (
          <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 font-mono text-xs text-[var(--text-secondary)]">
            {digestStatus}
          </div>
        ) : null}

        {stats ? (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-4">
              {(["24h", "7d", "30d"] as const).map((win) => (
                <div
                  key={win}
                  className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 space-y-1"
                >
                  <p className="font-mono text-[11px] uppercase text-[var(--text-muted)]">
                    Visits ({win})
                  </p>
                  <p className="font-mono text-2xl font-semibold tabular-nums">
                    {stats.windows[win].totalVisits}
                  </p>
                  <p className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                    {stats.windows[win].uniqueVisitors} unique ·{" "}
                    {stats.windows[win].returningVisitors} returning
                  </p>
                </div>
              ))}

              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 space-y-1">
                <p className="font-mono text-[11px] uppercase text-[var(--text-muted)]">
                  Conversions (30d)
                </p>
                <p className="font-mono text-2xl font-semibold text-emerald-500 tabular-nums">
                  {stats.events.cvDownloads}
                </p>
                <p className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                  CV downloads · {stats.totalPings} total pings
                </p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 space-y-3">
                <h2 className="text-sm font-semibold">Top Locations (30d)</h2>
                <ul className="space-y-1.5 font-mono text-xs tabular-nums">
                  {stats.topLocations.length === 0 ? (
                    <li className="text-[var(--text-muted)]">No location data yet.</li>
                  ) : (
                    stats.topLocations.map((loc) => (
                      <li
                        key={`${loc.country}-${loc.city}`}
                        className="flex justify-between text-[var(--text-secondary)]"
                      >
                        <span>
                          {loc.city}, {loc.country}
                        </span>
                        <span className="text-[var(--text-primary)]">{loc.count}</span>
                      </li>
                    ))
                  )}
                </ul>
              </section>

              <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 space-y-3">
                <h2 className="text-sm font-semibold">Referrers &amp; ?ref= Attribution (30d)</h2>
                <ul className="space-y-1.5 font-mono text-xs tabular-nums">
                  {stats.attribution.length === 0 ? (
                    <li className="text-[var(--text-muted)]">No attribution data yet.</li>
                  ) : (
                    stats.attribution.map((item) => (
                      <li
                        key={item.source}
                        className="flex justify-between text-[var(--text-secondary)]"
                      >
                        <span title={item.source} className="truncate pr-3">
                          {item.source}
                        </span>
                        <span className="text-[var(--text-primary)]">{item.count}</span>
                      </li>
                    ))
                  )}
                </ul>
              </section>

              <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 space-y-3">
                <h2 className="text-sm font-semibold">Top Projects &amp; Scroll Milestones (30d)</h2>
                <ul className="space-y-1.5 font-mono text-xs tabular-nums">
                  {stats.events.topProjects.map((p) => (
                    <li key={p.target} className="flex justify-between text-[var(--text-secondary)]">
                      <span>project: {p.target}</span>
                      <span>{p.count}</span>
                    </li>
                  ))}
                  {stats.events.scrollMilestones.map((m) => (
                    <li key={m.milestone} className="flex justify-between text-[var(--text-muted)]">
                      <span>scroll: {m.milestone}%</span>
                      <span>{m.count}</span>
                    </li>
                  ))}
                  {stats.events.topProjects.length === 0 &&
                  stats.events.scrollMilestones.length === 0 ? (
                    <li className="text-[var(--text-muted)]">No opt-in engagement beacons yet.</li>
                  ) : null}
                </ul>
              </section>

              <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 space-y-3">
                <h2 className="text-sm font-semibold">Recent Desk Pings</h2>
                <ul className="space-y-2 text-xs">
                  {stats.recentPings.length === 0 ? (
                    <li className="font-mono text-[var(--text-muted)]">No desk pings logged.</li>
                  ) : (
                    stats.recentPings.map((ping) => (
                      <li
                        key={ping.id}
                        className="border-b border-[var(--border-hairline)] pb-1.5 last:border-none"
                      >
                        <div className="flex justify-between font-mono text-[11px] text-[var(--text-muted)]">
                          <span>{ping.sender || "Anonymous Recruiter"}</span>
                          <span>{ping.created_at}</span>
                        </div>
                        {ping.note ? (
                          <p className="mt-0.5 text-[var(--text-secondary)]">{ping.note}</p>
                        ) : null}
                      </li>
                    ))
                  )}
                </ul>
              </section>
            </div>

            <p className="font-mono text-[11px] text-[var(--text-muted)]">
              Retention policy: auto-pruning rows older than {stats.retentionDays} days · Generated{" "}
              {stats.generatedAt}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
