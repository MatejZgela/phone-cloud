import { useEffect, useState } from "react";
import {
  formatBatteryPct,
  formatBatteryStatus,
  formatBatteryTemp,
  formatCooldown,
  formatLoadAvg,
  formatUptime,
} from "../../lib/format";
import { useConsentStore } from "../../stores/useConsentStore";
import { useOsStore } from "../../stores/useOsStore";
import { useTelemetryStore, type TelemetryLogTone } from "../../stores/useTelemetryStore";
import { isTelemetryHistoryResponse, parseJsonSafely } from "../../types/api";
import { XrayIcon } from "../Icons";

type OscChannel = "load" | "ram" | "temp";
type OscWindow = "live" | "24h" | "7d";

function buildChart(
  values: readonly number[],
  minFloor: number,
  unitSuffix: string,
): {
  linePath: string;
  areaPath: string;
  pts: { x: number; y: number; value: number }[];
  unitSuffix: string;
} {
  if (values.length < 2) {
    return { linePath: "", areaPath: "", pts: [], unitSuffix };
  }
  const width = 280;
  const height = 64;
  const maxVal = Math.max(minFloor, ...values);

  const pts = values.map((value, idx) => {
    const x = (idx / Math.max(1, values.length - 1)) * width;
    const norm = Math.min(1, Math.max(0, value / maxVal));
    const y = height - 6 - norm * (height - 12);
    return { x, y, value };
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

  return { linePath, areaPath, pts, unitSuffix };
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
  const failoverMode = useTelemetryStore((s) => s.failoverMode);
  const powerMode = useTelemetryStore((s) => s.powerMode);
  const data = useTelemetryStore((s) => s.data);
  const loadHistory = useTelemetryStore((s) => s.loadHistory);
  const ramHistory = useTelemetryStore((s) => s.ramHistory);
  const tempHistory = useTelemetryStore((s) => s.tempHistory);
  const history24h = useTelemetryStore((s) => s.history24h);
  const history7d = useTelemetryStore((s) => s.history7d);
  const bootEvents = useTelemetryStore((s) => s.bootEvents);
  const pingTimestamps = useTelemetryStore((s) => s.pingTimestamps);
  const setHistoryData = useTelemetryStore((s) => s.setHistoryData);
  const eventLog = useTelemetryStore((s) => s.eventLog);
  const cooldownDisplaySec = useTelemetryStore((s) => s.cooldownDisplaySec);
  const ipRateLimitMessage = useTelemetryStore((s) => s.ipRateLimitMessage);
  const cadenceMs = useTelemetryStore((s) => s.cadenceMs);
  const jitterMs = useTelemetryStore((s) => s.jitterMs);
  const consent = useConsentStore((s) => s.consent);
  const toggleWireXray = useOsStore((s) => s.toggleWireXray);

  const [channel, setChannel] = useState<OscChannel>("load");
  const [windowKey, setWindowKey] = useState<OscWindow>("live");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    if (failoverMode || windowKey === "live") return;
    let active = true;
    const reqWindow = windowKey;
    fetch(`/api/telemetry/history?window=${reqWindow}`)
      .then((res) => (res.ok ? res.text() : ""))
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = parseJsonSafely(raw);
        if (isTelemetryHistoryResponse(parsed)) {
          setHistoryData(
            parsed.window,
            parsed.samples,
            parsed.bootEvents,
            parsed.pingTimestamps,
          );
        }
      })
      .catch(() => {
        // Silent fallback to live ring
      });
    return () => {
      active = false;
    };
  }, [failoverMode, setHistoryData, windowKey]);

  const activeSamples = windowKey === "24h" ? history24h : history7d;
  const series: number[] =
    windowKey === "live"
      ? channel === "load"
        ? loadHistory
        : channel === "ram"
          ? ramHistory
          : tempHistory
      : activeSamples
          .map((s) =>
            channel === "load"
              ? s.loadAvg1m
              : channel === "ram"
                ? s.memUsedPct
                : s.batteryTempC,
          )
          .filter((v): v is number => typeof v === "number" && Number.isFinite(v));

  const pingMarkerXs: number[] = (() => {
    if (windowKey === "live" || activeSamples.length < 2 || pingTimestamps.length === 0) {
      return [];
    }
    const minTs = activeSamples[0]!.ts;
    const maxTs = activeSamples[activeSamples.length - 1]!.ts;
    const span = maxTs - minTs;
    if (span <= 0) return [];
    const xs: number[] = [];
    for (const raw of pingTimestamps) {
      const parsed = Date.parse(raw.includes("T") ? raw : `${raw.replace(" ", "T")}Z`);
      if (!Number.isFinite(parsed) || parsed < minTs || parsed > maxTs) continue;
      xs.push(((parsed - minTs) / span) * 280);
    }
    return xs.slice(0, 40);
  })();

  const thermalStats = (() => {
    const temps = activeSamples
      .map((s) => s.batteryTempC)
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    if (temps.length === 0) return null;
    const min = Math.min(...temps);
    const max = Math.max(...temps);
    const avg = temps.reduce((a, b) => a + b, 0) / temps.length;
    return { min: min.toFixed(1), avg: avg.toFixed(1), max: max.toFixed(1) };
  })();

  const expectedSlots = windowKey === "7d" ? 7 * 24 * 60 : 24 * 60;
  const coveragePct =
    windowKey !== "live" && activeSamples.length > 0
      ? Math.min(100, Math.round((activeSamples.length / Math.min(96, expectedSlots)) * 100))
      : null;

  const bootKindCounts = bootEvents.reduce<Record<string, number>>((acc, ev) => {
    acc[ev.kind] = (acc[ev.kind] || 0) + 1;
    return acc;
  }, {});

  const channelMeta =
    channel === "load"
      ? { label: "CPU Load Average (1m)", floor: 0.8, stroke: "#10b981", unit: "" }
      : channel === "ram"
        ? { label: "Memory Used (%)", floor: 100, stroke: "#38bdf8", unit: "%" }
        : { label: "Battery Temp (°C)", floor: 50, stroke: "#f59e0b", unit: "°C" };

  const { linePath, areaPath, pts } = buildChart(
    series,
    channelMeta.floor,
    channelMeta.unit,
  );
  const activePt = hoverIdx !== null && pts[hoverIdx] ? pts[hoverIdx] : null;

  const batteryPct = data?.batteryPct ?? null;
  const batteryTempC = data?.batteryTempC ?? null;
  const batteryStatus = data?.batteryStatus ?? "UNAVAILABLE";
  const memUsedPct = data?.memUsedPct ?? null;
  const memTotalGb = data?.memTotalGb;
  const memLabel =
    memUsedPct !== null
      ? typeof memTotalGb === "number" && memTotalGb > 0
        ? `${((memUsedPct / 100) * memTotalGb).toFixed(2)} GB / ${memTotalGb} GB (${memUsedPct}%)`
        : `${memUsedPct}% RAM`
      : "—";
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
      {/* 3-Channel Truthful Oscilloscope */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3">
        <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
          <span className="truncate text-[var(--text-muted)]">{channelMeta.label}</span>
          <span className="shrink-0 tabular-nums font-semibold text-emerald-400">
            {activePt
              ? `${activePt.value}${channelMeta.unit}`
              : channel === "load"
                ? loadAvg1m !== null
                  ? formatLoadAvg(loadAvg1m)
                  : "—"
                : channel === "ram"
                  ? memUsedPct !== null
                    ? `${memUsedPct}%`
                    : "—"
                  : formatBatteryTemp(batteryTempC)}
          </span>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 font-mono text-[9px]">
          <div className="flex gap-1" role="tablist" aria-label="Telemetry channel">
            {(["load", "ram", "temp"] as const).map((ch) => (
              <button
                key={ch}
                type="button"
                role="tab"
                aria-selected={channel === ch}
                onClick={() => {
                  setChannel(ch);
                  setHoverIdx(null);
                }}
                className={`cursor-pointer rounded border px-1.5 py-0.5 uppercase ${
                  channel === ch
                    ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                    : "border-[var(--border-hairline)] text-[var(--text-muted)]"
                }`}
              >
                {ch}
              </button>
            ))}
          </div>

          <div className="flex gap-1" role="tablist" aria-label="Time window">
            {(["live", "24h", "7d"] as const).map((win) => (
              <button
                key={win}
                type="button"
                role="tab"
                aria-selected={windowKey === win}
                onClick={() => {
                  setWindowKey(win);
                  setHoverIdx(null);
                }}
                className={`cursor-pointer rounded border px-1.5 py-0.5 uppercase ${
                  windowKey === win
                    ? "border-white/30 bg-white/10 text-[var(--text-primary)]"
                    : "border-[var(--border-hairline)] text-[var(--text-muted)]"
                }`}
              >
                {win}
              </button>
            ))}
          </div>
        </div>

        <svg
          viewBox="0 0 280 64"
          tabIndex={0}
          aria-label={`${channelMeta.label} chart (${windowKey})`}
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => {
            if (pts.length === 0) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
            setHoverIdx(Math.round(ratio * (pts.length - 1)));
          }}
          onKeyDown={(e) => {
            if (pts.length === 0) return;
            if (e.key === "ArrowRight") {
              setHoverIdx((prev) => Math.min(pts.length - 1, (prev ?? -1) + 1));
            } else if (e.key === "ArrowLeft") {
              setHoverIdx((prev) => Math.max(0, (prev ?? pts.length) - 1));
            }
          }}
          className="mt-2 h-16 w-full cursor-crosshair rounded"
        >
          <line x1="0" y1="16" x2="280" y2="16" stroke="rgba(255,255,255,0.06)" strokeWidth="0.75" />
          <line x1="0" y1="32" x2="280" y2="32" stroke="rgba(255,255,255,0.06)" strokeWidth="0.75" />
          <line x1="0" y1="48" x2="280" y2="48" stroke="rgba(255,255,255,0.06)" strokeWidth="0.75" />
          {linePath ? (
            <>
              {areaPath ? <path d={areaPath} fill={channelMeta.stroke} fillOpacity="0.14" /> : null}
              {pingMarkerXs.map((x, idx) => (
                <line
                  key={`ping-${idx}`}
                  x1={x.toFixed(1)}
                  y1="0"
                  x2={x.toFixed(1)}
                  y2="64"
                  stroke="#f59e0b"
                  strokeOpacity="0.55"
                  strokeWidth="1"
                  strokeDasharray="2 2"
                />
              ))}
              <path
                d={linePath}
                fill="none"
                stroke={channelMeta.stroke}
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {activePt ? (
                <>
                  <line
                    x1={activePt.x}
                    y1="0"
                    x2={activePt.x}
                    y2="64"
                    stroke="rgba(255,255,255,0.28)"
                    strokeDasharray="2 2"
                  />
                  <circle cx={activePt.x} cy={activePt.y} r="3" fill={channelMeta.stroke} />
                </>
              ) : null}
            </>
          ) : (
            <text
              x="140"
              y="35"
              textAnchor="middle"
              fill={failoverMode ? "#f59e0b" : "#8b949e"}
              fontSize="8.5"
              fontFamily="JetBrains Mono, monospace"
              letterSpacing="1"
            >
              {failoverMode
                ? "FAILOVER · LIVE METRICS PAUSED"
                : windowKey === "live"
                  ? "ACQUIRING STREAM…"
                  : "COLLECTING SAMPLES…"}
            </text>
          )}
        </svg>

        <div className="mt-1.5 flex items-center justify-between font-mono text-[9px] text-[var(--text-muted)] tabular-nums">
          <span>
            Cadence: {cadenceMs !== null ? `${(cadenceMs / 1000).toFixed(2)}s` : "—"}
            {jitterMs !== null ? ` ±${jitterMs}ms` : ""}
          </span>
          <button
            type="button"
            onClick={toggleWireXray}
            title="Inspect live server latency, Web Vitals, and raw telemetry stream"
            className="inline-flex cursor-pointer items-center gap-1 text-emerald-400 hover:underline"
          >
            <XrayIcon className="h-2.5 w-2.5" />
            <span>Live Inspector</span>
          </button>
        </div>
      </section>

      {/* Dual Battery & Thermal Gauges */}
      <section className="grid grid-cols-2 gap-2">
        <div className="flex items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5">
          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
            <svg viewBox="0 0 60 60" className="h-14 w-14 -rotate-90" aria-hidden="true">
              <circle cx="30" cy="30" r={radius} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="4.5" />
              <circle
                cx="30"
                cy="30"
                r={radius}
                fill="none"
                stroke={powerMode === "ups" ? "#f59e0b" : "#10b981"}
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
              className={`truncate text-[10px] font-semibold ${
                powerMode === "ups" ? "text-amber-400" : "text-emerald-400"
              }`}
            >
              {powerMode === "ups" ? "AC Lost · Battery" : "Cap Policy 80%"}
            </p>
            <p className="truncate text-[9.5px] text-[var(--text-secondary)]">
              {formatBatteryStatus(batteryStatus)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5">
          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
            <svg viewBox="0 0 60 60" className="h-14 w-14 -rotate-90" aria-hidden="true">
              <circle cx="30" cy="30" r={radius} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="4.5" />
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
            <p className="truncate text-[9.5px] text-[var(--text-secondary)]">
              {formatBatteryTemp(batteryTempC)}
            </p>
          </div>
        </div>
      </section>

      {/* Memory, Uptime, Total Pings & Multi-Visitor Presence */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 font-mono tabular-nums">
        <div className="flex items-center justify-between text-[10px]">
          <span className="uppercase text-[var(--text-muted)]">Memory (RAM)</span>
          <span className="font-semibold text-[var(--text-primary)]">{memLabel}</span>
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${memUsedPct ?? 0}%` }}
          />
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-[var(--border-hairline)] pt-2 text-[10px]">
          <div>
            <span className="block text-[9px] uppercase text-[var(--text-muted)]">Uptime</span>
            <span className="font-semibold text-[var(--text-primary)]">
              {data ? formatUptime(data.uptimeSec) : "—"}
            </span>
          </div>
          <div className="text-center">
            <span className="block text-[9px] uppercase text-[var(--text-muted)]">Streams</span>
            <span className="font-semibold text-[var(--text-primary)]">
              {data?.activeStreams !== undefined
                ? `${data.activeStreams}/${data.maxStreams ?? 50}`
                : "—"}
            </span>
          </div>
          <div className="text-right">
            <span className="block text-[9px] uppercase text-[var(--text-muted)]">Pings</span>
            <span className="font-semibold text-emerald-400">
              {data ? data.totalPings : "—"}
            </span>
          </div>
        </div>

        {data?.activePops && data.activePops.length > 0 ? (
          <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-[var(--border-hairline)] pt-2 text-[9px]">
            <span className="uppercase text-[var(--text-muted)]">Edge PoPs:</span>
            {data.activePops.map((item) => (
              <span
                key={item.pop}
                className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-1.5 py-0.5 text-emerald-300"
              >
                {item.pop} ({item.count})
              </span>
            ))}
          </div>
        ) : null}
      </section>

      {/* 7-Day / 24h Bare-Metal SLO & Thermal Envelope */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 font-mono text-[9.5px] tabular-nums">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="uppercase tracking-wider text-[var(--text-muted)]">
            Bare-Metal SLO &amp; Surge Record
          </span>
          {data?.peakRpm && data.peakRpm > 0 ? (
            <span className="rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-[8.5px] text-emerald-300">
              Peak survived: {data.peakRpm} req/min
            </span>
          ) : null}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <span className="block text-[8.5px] uppercase text-[var(--text-muted)]">Thermal</span>
            <span className="text-[var(--text-secondary)]">
              {thermalStats ? `${thermalStats.min}/${thermalStats.avg}/${thermalStats.max}°C` : formatBatteryTemp(batteryTempC)}
            </span>
          </div>
          <div className="text-center">
            <span className="block text-[8.5px] uppercase text-[var(--text-muted)]">
              {windowKey === "live" ? "Current RPM" : "Coverage"}
            </span>
            <span className="text-[var(--text-secondary)]">
              {windowKey === "live"
                ? data?.currentRpm ?? "—"
                : coveragePct !== null
                  ? `${coveragePct}%`
                  : "—"}
            </span>
          </div>
          <div className="text-right">
            <span className="block text-[8.5px] uppercase text-[var(--text-muted)]">Actuations</span>
            <span className="text-amber-300">
              {pingMarkerXs.length > 0 ? `${pingMarkerXs.length} marks` : `${data?.totalPings ?? 0} total`}
            </span>
          </div>
        </div>
        {Object.keys(bootKindCounts).length > 0 ? (
          <p className="mt-1.5 border-t border-[var(--border-hairline)] pt-1.5 text-[8.5px] text-[var(--text-muted)]">
            Events:{" "}
            {Object.entries(bootKindCounts)
              .map(([k, v]) => `${k.replace("_", " ")}=${v}`)
              .join(" · ")}
          </p>
        ) : null}
      </section>

      {/* Boot & Restart Ledger */}
      {bootEvents.length > 0 ? (
        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 font-mono text-[9.5px] tabular-nums">
          <p className="mb-1.5 uppercase tracking-wider text-[var(--text-muted)]">
            Boot &amp; Restart Ledger
          </p>
          <ul className="space-y-1">
            {bootEvents.slice(0, 5).map((ev) => (
              <li key={ev.id} className="flex items-center justify-between gap-2">
                <span className="truncate text-[var(--text-secondary)]">
                  {ev.kind.replace("_", " ")}
                </span>
                <span className="shrink-0 text-[var(--text-muted)]">
                  {ev.startedAt.slice(5, 16)} · up {formatUptime(ev.osUptimeSec)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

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
