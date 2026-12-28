import { useEffect, useState } from "react";
import {
  getWebVitalsSnapshot,
  initWebVitals,
  subscribeWebVitals,
  type WebVitalsSnapshot,
} from "../lib/webVitals";
import { useOsStore } from "../stores/useOsStore";
import { useTelemetryStore } from "../stores/useTelemetryStore";
import { isXrayResponse, parseJsonSafely, type XrayResponse } from "../types/api";
import { XrayIcon } from "./Icons";

interface ParsedServerTiming {
  dbMs: number | null;
  totalMs: number | null;
  raw: string;
}

function parseServerTiming(headerValue: string | null): ParsedServerTiming | null {
  if (!headerValue) return null;
  const dbMatch = headerValue.match(/\bdb\s*;\s*dur=([\d.]+)/i);
  const totalMatch = headerValue.match(/\btotal\s*;\s*dur=([\d.]+)/i);
  const dbMs = dbMatch ? Number(dbMatch[1]) : null;
  const totalMs = totalMatch ? Number(totalMatch[1]) : null;
  return {
    dbMs: dbMs !== null && Number.isFinite(dbMs) ? dbMs : null,
    totalMs: totalMs !== null && Number.isFinite(totalMs) ? totalMs : null,
    raw: headerValue,
  };
}

export function WireXrayDrawer() {
  const open = useOsStore((s) => s.wireXrayOpen);
  const setOpen = useOsStore((s) => s.setWireXrayOpen);
  const status = useTelemetryStore((s) => s.status);
  const failoverMode = useTelemetryStore((s) => s.failoverMode);
  const reconnectAttempt = useTelemetryStore((s) => s.reconnectAttempt);
  const wireFrames = useTelemetryStore((s) => s.wireFrames);
  const cadenceMs = useTelemetryStore((s) => s.cadenceMs);
  const jitterMs = useTelemetryStore((s) => s.jitterMs);

  const [probeLoading, setProbeLoading] = useState(false);
  const [probeError, setProbeError] = useState<string | null>(null);
  const [probeRttMs, setProbeRttMs] = useState<number | null>(null);
  const [serverTiming, setServerTiming] = useState<ParsedServerTiming | null>(null);
  const [xray, setXray] = useState<XrayResponse | null>(null);
  const [perfStats, setPerfStats] = useState<WebVitalsSnapshot>(() => getWebVitalsSnapshot());

  useEffect(() => {
    if (!open) return;
    initWebVitals();
    setPerfStats(getWebVitalsSnapshot());
    const unsubscribe = subscribeWebVitals((snap) => setPerfStats(snap));

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      unsubscribe();
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open, setOpen]);

  if (!open) return null;

  async function runEchoProbe() {
    if (probeLoading || failoverMode) return;
    setProbeLoading(true);
    setProbeError(null);
    const t0 =
      typeof performance !== "undefined" ? performance.now() : Date.now();
    try {
      const res = await fetch("/api/xray", { cache: "no-store" });
      const rtt = Math.round(
        (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0,
      );
      setProbeRttMs(rtt);
      setServerTiming(parseServerTiming(res.headers.get("server-timing")));
      if (!res.ok) {
        setProbeError(`HTTP ${res.status}`);
        return;
      }
      const parsed = parseJsonSafely(await res.text());
      if (!isXrayResponse(parsed)) {
        setProbeError("Unexpected /api/xray payload");
        return;
      }
      setXray(parsed);
    } catch {
      setProbeError("Could not reach Mi 9T origin");
    } finally {
      setProbeLoading(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Live Network Inspector (Wire X-Ray)"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-4xl rounded-xl border border-[var(--border-strong)] bg-[#06080a]/96 font-mono text-[11px] text-[var(--text-primary)] shadow-2xl backdrop-blur-md"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <XrayIcon className="h-3.5 w-3.5 text-emerald-400" />
          <span className="font-semibold uppercase tracking-wider">
            Live Network Inspector · Wire X-Ray
          </span>
          <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-1.5 py-0.5 text-[9.5px] text-[var(--text-muted)]">
            {status.toUpperCase()}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={probeLoading || failoverMode}
            onClick={() => void runEchoProbe()}
            className="cursor-pointer rounded border border-emerald-500/45 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {probeLoading ? "Probing…" : "Send 1x Echo Probe"}
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close Wire X-Ray Inspector"
            className="cursor-pointer rounded border border-[var(--border-hairline)] px-2 py-1 text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            Esc
          </button>
        </div>
      </div>

      <div className="os-scroll-hidden grid max-h-[55dvh] grid-cols-1 gap-3 p-4 md:grid-cols-2">
        {/* Left: Echo Probe + Runtime Internals + Self-Telemetry */}
        <div className="space-y-3">
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5">
            <p className="mb-1.5 text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
              Safe Echo Probe (GET /api/xray · Zero Motor Actuation)
            </p>
            {probeError ? (
              <p className="text-[10.5px] text-rose-400">{probeError}</p>
            ) : xray ? (
              <div className="grid grid-cols-2 gap-1.5 text-[10px] tabular-nums">
                <div>
                  <span className="block text-[9px] text-[var(--text-muted)]">Route</span>
                  <span className="text-emerald-300">
                    Edge [{xray.edgePop}] → {xray.node}
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] text-[var(--text-muted)]">RTT vs Compute</span>
                  <span>
                    {probeRttMs ?? "—"}ms RTT / {xray.totalServerMs}ms srv
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] text-[var(--text-muted)]">SQLite Query</span>
                  <span>
                    {xray.dbLatencyMs}ms ({xray.sqlitePages}pg · {xray.sqliteSizeKb}KB)
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] text-[var(--text-muted)]">Event Loop Lag</span>
                  <span>
                    p50 {xray.eventLoopLagMs.p50}ms · p99 {xray.eventLoopLagMs.p99}ms
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] text-[var(--text-muted)]">V8 Heap</span>
                  <span>
                    {xray.heapUsedMb} / {xray.heapLimitMb} MB
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] text-[var(--text-muted)]">SSE Slots</span>
                  <span>
                    {xray.activeStreams} / {xray.maxStreams} · {xray.nodeVersion}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="block text-[9px] text-[var(--text-muted)]">Server-Timing Header</span>
                  <span className="text-[var(--text-secondary)]">
                    {serverTiming
                      ? `db=${serverTiming.dbMs ?? "—"}ms · total=${serverTiming.totalMs ?? "—"}ms`
                      : "not reported"}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-[10px] text-[var(--text-muted)]">
                {failoverMode
                  ? "Echo probe paused while viewing edge failover mirror."
                  : "Click 'Send 1x Echo Probe' to measure live Edge PoP → Mi 9T latency and inspect Node 22 internals."}
              </p>
            )}
          </div>

          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5">
            <p className="mb-1.5 text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
              Stream State &amp; Real Web Vitals (PerformanceObserver)
            </p>
            <div className="grid grid-cols-3 gap-2 text-[10px] tabular-nums">
              <div>
                <span className="block text-[9px] text-[var(--text-muted)]">Cadence</span>
                <span className="text-emerald-300">
                  {cadenceMs !== null ? `${(cadenceMs / 1000).toFixed(2)}s` : "—"}
                  {jitterMs !== null ? ` ±${jitterMs}ms` : ""}
                </span>
              </div>
              <div>
                <span className="block text-[9px] text-[var(--text-muted)]">JS / TTFB</span>
                <span>
                  {perfStats.jsTransferKb !== null
                    ? `${perfStats.jsTransferKb} KB`
                    : "—"}{" "}
                  / {perfStats.ttfbMs !== null ? `${perfStats.ttfbMs}ms` : "—"}
                </span>
              </div>
              <div>
                <span className="block text-[9px] text-[var(--text-muted)]">LCP / CLS / INP</span>
                <span>
                  {perfStats.lcpMs !== null ? `${perfStats.lcpMs}ms` : "—"} /{" "}
                  {perfStats.cls !== null ? perfStats.cls.toFixed(3) : "—"} /{" "}
                  {perfStats.inpMs !== null ? `${perfStats.inpMs}ms` : "—"}
                </span>
              </div>
            </div>
            <p className="mt-2 border-t border-[var(--border-hairline)] pt-1.5 text-[9.5px] text-[var(--text-muted)]">
              Backoff state: {status} · attempt {reconnectAttempt} (1s→30s + jitter, 5s snapshot fallback)
            </p>
          </div>
        </div>

        {/* Right: Raw SSE Wire Frame Ring Buffer */}
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5">
          <div className="mb-1.5 flex items-center justify-between text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
            <span>Raw Wire Buffer ({wireFrames.length}/30)</span>
            <span>event · bytes · Δt</span>
          </div>
          <ul className="os-scroll-hidden max-h-44 space-y-1.5 text-[9.5px] tabular-nums">
            {wireFrames.length === 0 ? (
              <li className="text-[var(--text-muted)]">Waiting for incoming frames…</li>
            ) : (
              wireFrames.map((frame) => (
                <li
                  key={frame.id}
                  className="rounded border border-[var(--border-hairline)] bg-[#06080a] p-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-emerald-400">{frame.event}</span>
                    <span className="text-[var(--text-muted)]">
                      {frame.bytes}B · {frame.deltaMs !== null ? `${frame.deltaMs}ms` : "init"} ·{" "}
                      {frame.time}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[var(--text-muted)]">{frame.preview}</p>
                </li>
              ))
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
