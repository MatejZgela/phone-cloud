import { PROFILE } from "../data/profile";
import { trackEvent } from "../lib/analytics";
import { formatBatteryPct } from "../lib/format";
import { useOsStore } from "../stores/useOsStore";
import { useTelemetryStore } from "../stores/useTelemetryStore";
import type { PopCount } from "../types/api";
import { DownloadIcon, SearchIcon, XrayIcon } from "./Icons";

const EMPTY_POPS: readonly PopCount[] = [];

export function WorkstationTopBar() {
  const status = useTelemetryStore((s) => s.status);
  const failoverMode = useTelemetryStore((s) => s.failoverMode);
  const failoverDrill = useTelemetryStore((s) => s.failoverDrill);
  const activeStreams = useTelemetryStore((s) => s.data?.activeStreams ?? null);
  const maxStreams = useTelemetryStore((s) => s.data?.maxStreams ?? null);
  const activePops = useTelemetryStore((s) => s.data?.activePops ?? EMPTY_POPS);
  const powerMode = useTelemetryStore((s) => s.powerMode);
  const batteryPct = useTelemetryStore((s) => s.data?.batteryPct ?? null);
  const openApp = useOsStore((s) => s.openApp);
  const toggleWireXray = useOsStore((s) => s.toggleWireXray);
  const toggleCommandPalette = useOsStore((s) => s.toggleCommandPalette);

  const statusText = failoverMode
    ? failoverDrill
      ? "EDGE FAILOVER DRILL · SIMULATED CUT"
      : "EDGE FAILOVER · MI 9T OFFLINE"
    : status === "live"
      ? "LIVE TELEMETRY STREAM"
      : status === "snapshot"
        ? "HIGH TRAFFIC · SNAPSHOT MODE"
        : status === "offline"
          ? "STREAM OFFLINE"
          : status === "reconnecting"
            ? "RECONNECTING"
            : "CONNECTING";

  const dotClass = failoverMode
    ? "bg-amber-500"
    : status === "live"
      ? "bg-emerald-500 animate-pulse"
      : status === "snapshot"
        ? "bg-amber-400"
        : status === "offline"
          ? "bg-rose-500"
          : "bg-amber-500 animate-pulse";

  const textClass = failoverMode
    ? "text-amber-400"
    : status === "live"
      ? "text-emerald-400"
      : status === "snapshot"
        ? "text-amber-300"
        : status === "offline"
          ? "text-rose-400"
          : "text-amber-400";

  const popSummary =
    activePops.length > 0
      ? activePops
          .slice(0, 3)
          .map((item) => `${item.pop}(${item.count})`)
          .join(" ")
      : "";

  return (
    <>
    {powerMode === "ups" && !failoverMode ? (
      <div
        role="status"
        className="hidden lg:flex shrink-0 items-center justify-center gap-2 border-b border-amber-500/45 bg-amber-500/15 px-4 py-1 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-amber-300"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
        <span>
          AC POWER LOST IN PULA · RUNNING ON BATTERY
          {batteryPct !== null ? ` (${formatBatteryPct(batteryPct)})` : ""}
        </span>
      </div>
    ) : null}
    <header className="hidden lg:flex h-[52px] shrink-0 items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/90 px-6 backdrop-blur-sm">
      <div className="min-w-0">
        <div className="flex items-center gap-2 font-mono text-xs tracking-wider">
          <span className="font-semibold text-[var(--text-primary)]">MATEJ ŽGELA</span>
          <span className="text-[var(--text-muted)]">//</span>
          <span className="text-[var(--text-muted)]">PHONE CLOUD</span>
        </div>
        <div className="mt-0.5 flex items-center gap-2 font-mono text-[10px] tracking-widest tabular-nums">
          <span
            className="inline-flex items-center gap-1.5"
            title="Live Server-Sent Events (SSE) stream pushed every 2.5s from the Mi 9T in Pula"
          >
            <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
            <span className={textClass}>{statusText}</span>
          </span>
          {activeStreams !== null && maxStreams !== null && !failoverMode ? (
            <span
              className="text-[var(--text-muted)]"
              title="Active Server-Sent Events (SSE) connections"
            >
              · {activeStreams}/{maxStreams} live{popSummary ? ` · ${popSummary}` : ""}
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggleCommandPalette}
          aria-label="Open command palette"
          className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 font-mono text-[10.5px] text-[var(--text-muted)] transition-colors hover:border-white/25 hover:text-[var(--text-primary)]"
        >
          <SearchIcon className="h-3 w-3" />
          <span>Jump / Actions</span>
          <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-1 py-0.5 text-[9px] text-[var(--text-secondary)]">
            ⌘K
          </kbd>
        </button>

        <button
          type="button"
          onClick={toggleWireXray}
          title="Inspect live server latency, Web Vitals, and raw telemetry stream (Ctrl+Shift+X)"
          aria-label="Toggle Live Network Inspector (Wire X-Ray)"
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 font-mono text-[10.5px] text-[var(--text-muted)] transition-colors hover:border-emerald-500/45 hover:text-emerald-300"
        >
          <XrayIcon className="h-3 w-3" />
          <span>Live Inspector</span>
        </button>
      </div>

      <div className="flex items-center gap-3">
        <a
          href={PROFILE.cvPath}
          download={PROFILE.cvDownloadName}
          onClick={() => trackEvent("cv_download", "topbar")}
          className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-mono text-xs text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
        >
          <DownloadIcon className="h-3.5 w-3.5" />
          <span>Download CV</span>
        </a>
        <button
          type="button"
          onClick={() => openApp("actuator")}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-amber-500/45 bg-amber-500/10 px-4 py-1.5 font-mono text-xs font-medium text-amber-300 transition-colors hover:border-amber-400 hover:bg-amber-500/20"
        >
          <span>Ping Matej&apos;s Desk</span>
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </header>
    </>
  );
}
