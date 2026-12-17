import {
  formatBatteryPct,
  formatBatteryStatus,
  formatBatteryTemp,
  formatLoadAvg,
  formatUptime,
} from "../lib/format";
import { useTelemetryStore } from "../stores/useTelemetryStore";
import type { TelemetryConnectionStatus } from "../types/api";

function getStatusMeta(status: TelemetryConnectionStatus): {
  label: string;
  dotClass: string;
  pulse: boolean;
} {
  switch (status) {
    case "live":
      return {
        label: "Online on Xiaomi Mi 9T · Pula, HR",
        dotClass: "bg-emerald-500",
        pulse: true,
      };
    case "connecting":
      return {
        label: "Connecting to Xiaomi Mi 9T · Pula, HR",
        dotClass: "bg-amber-500",
        pulse: false,
      };
    case "reconnecting":
      return {
        label: "Reconnecting to Mi 9T · Pula, HR",
        dotClass: "bg-amber-500",
        pulse: false,
      };
    case "offline":
      return {
        label: "Mi 9T Telemetry Offline",
        dotClass: "bg-rose-500",
        pulse: false,
      };
  }
}

export function TelemetryBar() {
  const status = useTelemetryStore((s) => s.status);
  const batteryTempC = useTelemetryStore((s) => s.data?.batteryTempC ?? null);
  const batteryPct = useTelemetryStore((s) => s.data?.batteryPct ?? null);
  const batteryStatus = useTelemetryStore((s) => s.data?.batteryStatus ?? "UNAVAILABLE");
  const memUsedPct = useTelemetryStore((s) => s.data?.memUsedPct ?? null);
  const loadAvg1m = useTelemetryStore((s) => s.data?.loadAvg1m ?? null);
  const uptimeSec = useTelemetryStore((s) => s.data?.uptimeSec ?? null);
  const totalPings = useTelemetryStore((s) => s.data?.totalPings ?? null);
  const hasData = useTelemetryStore((s) => s.data !== null);

  const statusMeta = getStatusMeta(status);
  const isWarm = batteryTempC !== null && batteryTempC >= 40;

  return (
    <aside
      id="telemetry"
      aria-label="Live Xiaomi Mi 9T Hardware Telemetry"
      className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/95 backdrop-blur-sm transition-colors duration-300"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-1.5 px-4 py-1.5 text-[11px] sm:px-6">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="relative flex h-2 w-2 shrink-0">
            {statusMeta.pulse ? (
              <span
                className={`absolute inline-flex h-full w-full animate-ping rounded-full ${statusMeta.dotClass} opacity-60`}
              />
            ) : null}
            <span className={`relative inline-flex h-2 w-2 rounded-full ${statusMeta.dotClass}`} />
          </span>
          <span className="font-mono font-medium tracking-tight text-[var(--text-primary)] truncate">
            {statusMeta.label}
          </span>
        </div>

        <dl className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
          <div className="flex items-center gap-1.5">
            <dt>TEMP</dt>
            <dd
              className={
                isWarm
                  ? "font-medium text-amber-500"
                  : "font-medium text-[var(--text-primary)]"
              }
            >
              {hasData ? formatBatteryTemp(batteryTempC) : "—"}
            </dd>
          </div>

          <div className="flex items-center gap-1.5">
            <dt>BAT</dt>
            <dd className="font-medium text-[var(--text-primary)]">
              {hasData
                ? `${formatBatteryPct(batteryPct)} · ${formatBatteryStatus(batteryStatus)}`
                : "—"}
            </dd>
          </div>

          <div className="flex items-center gap-1.5">
            <dt>RAM</dt>
            <dd className="font-medium text-[var(--text-primary)]">
              {memUsedPct !== null ? `${memUsedPct}%` : "—"}
            </dd>
          </div>

          <div className="hidden sm:flex items-center gap-1.5">
            <dt>LOAD</dt>
            <dd className="font-medium text-[var(--text-primary)]">
              {loadAvg1m !== null ? formatLoadAvg(loadAvg1m) : "—"}
            </dd>
          </div>

          <div className="flex items-center gap-1.5">
            <dt>UPTIME</dt>
            <dd className="font-medium text-[var(--text-primary)]">
              {uptimeSec !== null ? formatUptime(uptimeSec) : "—"}
            </dd>
          </div>

          <div className="flex items-center gap-1.5 border-l border-[var(--border-hairline)] pl-3">
            <dt>PINGS</dt>
            <dd className="font-semibold text-emerald-500">
              {totalPings !== null ? totalPings : "—"}
            </dd>
          </div>
        </dl>
      </div>
    </aside>
  );
}
