import {
  formatBatteryPct,
  formatBatteryStatus,
  formatBatteryTemp,
  formatCooldown,
  formatLoadAvg,
  formatUptime,
} from "../../lib/format";
import { useConsentStore } from "../../stores/useConsentStore";
import { useTelemetryStore, type TelemetryLogTone } from "../../stores/useTelemetryStore";

function buildLoadChart(values: readonly number[]): {
  linePath: string;
  areaPath: string;
} {
  const width = 280;
  const height = 64;
  const series =
    values.length >= 2
      ? values
      : [0.16, 0.21, 0.19, 0.24, 0.22, 0.28, 0.25, 0.3, 0.27, 0.24];
  const maxVal = Math.max(0.8, ...series);

  const pts = series.map((val, idx) => {
    const x = (idx / Math.max(1, series.length - 1)) * width;
    const norm = Math.min(1, Math.max(0, val / maxVal));
    const y = height - 6 - norm * (height - 12);
    return { x, y };
  });

  const linePath = pts
    .map((pt, idx) => `${idx === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(" ");
  const first = pts[0];
  const last = pts[pts.length - 1];
  const areaPath =
    first && last
      ? `${linePath} L${last.x.toFixed(1)},${height} L${first.x.toFixed(1)},${height} Z`
      : "";

  return { linePath, areaPath };
}

function logToneClass(tone: TelemetryLogTone): string {
  switch (tone) {
    case "ok":
      return "text-emerald-400";
    case "warn":
      return "text-amber-400";
    case "error":
      return "text-rose-400";
    case "info":
      return "text-[var(--text-secondary)]";
  }
}

export function TelemetryScreen() {
  const status = useTelemetryStore((s) => s.status);
  const data = useTelemetryStore((s) => s.data);
  const loadHistory = useTelemetryStore((s) => s.loadHistory);
  const eventLog = useTelemetryStore((s) => s.eventLog);
  const cooldownDisplaySec = useTelemetryStore((s) => s.cooldownDisplaySec);
  const ipRateLimitMessage = useTelemetryStore((s) => s.ipRateLimitMessage);
  const consent = useConsentStore((s) => s.consent);

  const { linePath, areaPath } = buildLoadChart(loadHistory);

  const batteryPct = data?.batteryPct ?? null;
  const batteryTempC = data?.batteryTempC ?? null;
  const batteryStatus = data?.batteryStatus ?? "UNAVAILABLE";
  const memUsedPct = data?.memUsedPct ?? null;
  const memUsedGb = memUsedPct !== null ? ((memUsedPct / 100) * 6).toFixed(2) : null;
  const loadAvg1m = data?.loadAvg1m ?? null;

  const batteryRatio =
    batteryPct === null ? 0 : Math.min(100, Math.max(0, Math.round(batteryPct)));
  const tempRatio =
    batteryTempC === null
      ? 0
      : Math.min(100, Math.max(0, Math.round(((batteryTempC - 20) / 35) * 100)));

  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  const batteryDash = circumference * (1 - batteryRatio / 100);
  const tempDash = circumference * (1 - tempRatio / 100);

  const tempMeta =
    batteryTempC === null
      ? { label: "N/A", stroke: "#71717a", text: "text-[var(--text-muted)]" }
      : batteryTempC >= 45
        ? { label: "HOT", stroke: "#f43f5e", text: "text-rose-400" }
        : batteryTempC >= 40
          ? { label: "WARM", stroke: "#d99335", text: "text-amber-400" }
          : { label: "STABLE", stroke: "#10b981", text: "text-emerald-400" };

  return (
    <div className="os-scroll-hidden h-full w-full space-y-2.5 px-3 py-2.5">
      {/* Live Load Average Sparkline */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3">
        <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider">
          <span className="text-[var(--text-muted)]">CPU Load Average (1m)</span>
          <span className="tabular-nums font-semibold text-emerald-400">
            {loadAvg1m !== null ? formatLoadAvg(loadAvg1m) : "—"}
          </span>
        </div>

        <svg viewBox="0 0 280 64" aria-hidden="true" className="mt-2 h-16 w-full">
          <line x1="0" y1="16" x2="280" y2="16" stroke="rgba(255,255,255,0.06)" strokeWidth="0.75" />
          <line x1="0" y1="32" x2="280" y2="32" stroke="rgba(255,255,255,0.06)" strokeWidth="0.75" />
          <line x1="0" y1="48" x2="280" y2="48" stroke="rgba(255,255,255,0.06)" strokeWidth="0.75" />
          {areaPath ? <path d={areaPath} fill="#10b981" fillOpacity="0.16" /> : null}
          <path
            d={linePath}
            fill="none"
            stroke="#10b981"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </section>

      {/* Dual Battery & Thermal Gauges */}
      <section className="grid grid-cols-2 gap-2">
        <div className="flex items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5">
          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
            <svg viewBox="0 0 60 60" className="h-14 w-14 -rotate-90" aria-hidden="true">
              <circle
                cx="30"
                cy="30"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="4.5"
              />
              <circle
                cx="30"
                cy="30"
                r={radius}
                fill="none"
                stroke="#10b981"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={batteryDash}
              />
            </svg>
            <span className="absolute font-mono text-[11px] font-semibold tabular-nums">
              {formatBatteryPct(batteryPct)}
            </span>
          </div>
          <div className="min-w-0 font-mono">
            <p className="text-[9.5px] uppercase text-[var(--text-muted)]">Battery</p>
            <p
              title="80% CAP"
              className="truncate text-[11px] font-semibold text-emerald-400"
            >
              80% CAP
            </p>
            <p
              title={formatBatteryStatus(batteryStatus)}
              className="truncate text-[9.5px] text-[var(--text-secondary)]"
            >
              {formatBatteryStatus(batteryStatus)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5">
          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
            <svg viewBox="0 0 60 60" className="h-14 w-14 -rotate-90" aria-hidden="true">
              <circle
                cx="30"
                cy="30"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="4.5"
              />
              <circle
                cx="30"
                cy="30"
                r={radius}
                fill="none"
                stroke={tempMeta.stroke}
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={tempDash}
              />
            </svg>
            <span className="absolute font-mono text-[10px] font-semibold tabular-nums">
              {batteryTempC !== null ? `${batteryTempC.toFixed(1)}°` : "N/A"}
            </span>
          </div>
          <div className="min-w-0 font-mono">
            <p className="text-[9.5px] uppercase text-[var(--text-muted)]">Thermal</p>
            <p className={`text-[11px] font-semibold ${tempMeta.text}`}>{tempMeta.label}</p>
            <p
              title={formatBatteryTemp(batteryTempC)}
              className="truncate text-[9.5px] text-[var(--text-secondary)]"
            >
              {formatBatteryTemp(batteryTempC)}
            </p>
          </div>
        </div>
      </section>

      {/* Memory, Uptime & Total Pings */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 font-mono tabular-nums">
        <div className="flex items-center justify-between text-[10px]">
          <span className="uppercase text-[var(--text-muted)]">Memory (RAM)</span>
          <span className="font-semibold text-[var(--text-primary)]">
            {memUsedGb !== null ? `${memUsedGb} GB / 6 GB (${memUsedPct}%)` : "— / 6 GB"}
          </span>
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${memUsedPct ?? 0}%` }}
          />
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-[var(--border-hairline)] pt-2 text-[10px]">
          <div>
            <span className="block text-[9px] uppercase text-[var(--text-muted)]">Uptime</span>
            <span className="font-semibold text-[var(--text-primary)]">
              {data ? formatUptime(data.uptimeSec) : "—"}
            </span>
          </div>
          <div className="text-right">
            <span className="block text-[9px] uppercase text-[var(--text-muted)]">
              Total Desk Pings
            </span>
            <span className="font-semibold text-emerald-400">
              {data ? `${data.totalPings} pings` : "—"}
            </span>
          </div>
        </div>
      </section>

      {/* SSE Live Event Stream Terminal */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[#06080a] p-3 font-mono text-[10px] tabular-nums">
        <div className="mb-1.5 flex items-center justify-between border-b border-[var(--border-hairline)] pb-1.5 uppercase tracking-wider">
          <span className="text-[var(--text-secondary)]">SSE Live Event Stream</span>
          <span className="text-[var(--text-muted)]">
            {ipRateLimitMessage
              ? "IP LIMIT 2/15M"
              : cooldownDisplaySec > 0
                ? `CD ${formatCooldown(cooldownDisplaySec)}`
                : "2500MS TICK"}
          </span>
        </div>
        <ul className="os-scroll-hidden max-h-28 space-y-1">
          {eventLog.length === 0 ? (
            <li className="text-[var(--text-muted)]">
              Waiting for /api/telemetry SSE frame ({status})…
            </li>
          ) : (
            eventLog.map((entry) => (
              <li
                key={entry.id}
                title={`[${entry.time}] ${entry.tag} ${entry.detail}`}
                className="flex min-w-0 items-baseline gap-1.5"
              >
                <span className="shrink-0 text-[var(--text-muted)]">[{entry.time}]</span>
                <span className={`shrink-0 font-semibold ${logToneClass(entry.tone)}`}>
                  {entry.tag}
                </span>
                <span title={entry.detail} className="truncate text-[var(--text-muted)]">
                  {entry.detail}
                </span>
              </li>
            ))
          )}
        </ul>
      </section>

      {/* Network & Observability Indicators */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 font-mono text-[10px]">
        <p className="mb-2 uppercase tracking-wider text-[var(--text-muted)]">
          Network &amp; Observability
        </p>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[var(--text-muted)]">Cloudflare Tunnel</span>
            <span className="text-emerald-400">Zero Trust HTTP/2 SSE</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[var(--text-muted)]">Visitor Tracking</span>
            <span className="text-[var(--text-secondary)]">Daily-Salted SHA-256</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[var(--text-muted)]">Sentry Observability</span>
            <span className={consent === "accepted" ? "text-emerald-400" : "text-amber-400"}>
              {consent === "accepted" ? "Errors + Replay Active" : "Errors Only (Replay Gated)"}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
