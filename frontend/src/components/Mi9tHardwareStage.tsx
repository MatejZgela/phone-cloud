import type { CSSProperties, ReactNode } from "react";
import { ARCHITECTURE_NODES } from "../data/profile";
import {
  formatBatteryPct,
  formatBatteryStatus,
  formatBatteryTemp,
  formatCooldown,
  formatLoadAvg,
  formatUptime,
} from "../lib/format";
import {
  BEAT_REST_PROGRESS,
  computeHardwareVisuals,
  type HardwareBeatIndex,
} from "../lib/scrollytelling";
import { useTelemetryStore } from "../stores/useTelemetryStore";
import type { PingTraceEvent, TelemetryConnectionStatus } from "../types/api";

export type HardwareActuatorPhase =
  | "idle"
  | "intent_sent"
  | "motor_up"
  | "home_return"
  | "error";

export interface HardwareStageSnapshot {
  readonly cameraExtension: number;
  readonly hudOpacity: number;
  readonly explodeFactor: number;
  readonly climaxFactor: number;
  readonly actuatorPhase: HardwareActuatorPhase;
}

export interface Mi9tHardwareStageProps {
  /** Static beat snapshot for mobile (<1024px) or prefers-reduced-motion */
  readonly staticBeat?: HardwareBeatIndex;
  /** Highlighted architecture node id during Beat 03 tradeoff inspection */
  readonly highlightedNodeId?: string | null;
  /** Optional override renderer (e.g., future <canvas> frame sequence or video) */
  readonly customRenderer?: (snapshot: HardwareStageSnapshot) => ReactNode;
  readonly className?: string;
}

function deriveActuatorPhase(trace: readonly PingTraceEvent[]): HardwareActuatorPhase {
  if (trace.length === 0) return "idle";
  const stages = new Set(trace.map((item) => item.stage));
  if (stages.has("ERROR")) return "error";
  if (stages.has("HOME_RETURN")) return "home_return";
  if (stages.has("MOTOR_UP")) return "motor_up";
  if (stages.has("INTENT_SENT")) return "intent_sent";
  return "idle";
}

function getTelemetryStatusMeta(status: TelemetryConnectionStatus): {
  label: string;
  dotClass: string;
  textClass: string;
} {
  switch (status) {
    case "live":
      return {
        label: "SSE STREAM // ACTIVE",
        dotClass: "bg-emerald-500",
        textClass: "text-emerald-500",
      };
    case "connecting":
      return {
        label: "SSE // CONNECTING",
        dotClass: "bg-amber-500",
        textClass: "text-amber-500",
      };
    case "reconnecting":
      return {
        label: "SSE // RECONNECTING",
        dotClass: "bg-amber-500",
        textClass: "text-amber-500",
      };
    case "offline":
      return {
        label: "SSE // OFFLINE",
        dotClass: "bg-rose-500",
        textClass: "text-rose-500",
      };
  }
}

function getPhaseExtensionOverride(phase: HardwareActuatorPhase): number | null {
  switch (phase) {
    case "intent_sent":
      return 0.52;
    case "motor_up":
      return 1;
    case "home_return":
      return 0.18;
    case "error":
      return 0.25;
    case "idle":
      return null;
  }
}

function buildSparklinePoints(values: readonly number[]): {
  linePath: string;
  areaPath: string;
} {
  const width = 180;
  const height = 34;
  const series =
    values.length >= 2
      ? values
      : [0.18, 0.22, 0.19, 0.24, 0.21, 0.26, 0.23, 0.28, 0.25, 0.24];
  const maxVal = Math.max(0.6, ...series);

  const coords = series.map((val, idx) => {
    const x = (idx / Math.max(1, series.length - 1)) * width;
    const normalized = Math.min(1, Math.max(0, val / maxVal));
    const y = height - 4 - normalized * (height - 8);
    return { x, y };
  });

  const linePath = coords
    .map((pt, idx) => `${idx === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(" ");
  const last = coords[coords.length - 1];
  const first = coords[0];
  const areaPath =
    first && last
      ? `${linePath} L${last.x.toFixed(1)},${height} L${first.x.toFixed(1)},${height} Z`
      : "";

  return { linePath, areaPath };
}

export function Mi9tHardwareStage({
  staticBeat,
  highlightedNodeId = null,
  customRenderer,
  className = "",
}: Mi9tHardwareStageProps) {
  const status = useTelemetryStore((s) => s.status);
  const data = useTelemetryStore((s) => s.data);
  const cooldownDisplaySec = useTelemetryStore((s) => s.cooldownDisplaySec);
  const pingTrace = useTelemetryStore((s) => s.pingTrace);
  const loadHistory = useTelemetryStore((s) => s.loadHistory);
  const eventLog = useTelemetryStore((s) => s.eventLog);

  const actuatorPhase = deriveActuatorPhase(pingTrace);
  const statusMeta = getTelemetryStatusMeta(status);
  const staticVisuals =
    staticBeat !== undefined
      ? computeHardwareVisuals(BEAT_REST_PROGRESS[staticBeat])
      : null;

  const phaseOverride = getPhaseExtensionOverride(actuatorPhase);
  const hasActiveActuation = actuatorPhase !== "idle";

  if (customRenderer) {
    const snapshot: HardwareStageSnapshot = {
      cameraExtension: phaseOverride ?? staticVisuals?.cameraExtension ?? 0,
      hudOpacity: staticVisuals?.hudOpacity ?? 0,
      explodeFactor: staticVisuals?.explodeFactor ?? 0,
      climaxFactor: staticVisuals?.climaxFactor ?? 0,
      actuatorPhase,
    };
    return (
      <div
        data-testid="mi9t-hardware-stage"
        data-actuator-phase={actuatorPhase}
        className={className}
      >
        {customRenderer(snapshot)}
      </div>
    );
  }

  const batteryPct = data?.batteryPct ?? null;
  const batteryTempC = data?.batteryTempC ?? null;
  const batteryStatus = data?.batteryStatus ?? "UNAVAILABLE";
  const memUsedPct = data?.memUsedPct ?? null;
  const loadAvg1m = data?.loadAvg1m ?? null;
  const uptimeSec = data?.uptimeSec ?? null;
  const totalPings = data?.totalPings ?? null;

  const memUsedGb =
    memUsedPct !== null ? ((memUsedPct / 100) * 6).toFixed(2) : null;

  const tempToneClass =
    batteryTempC === null
      ? "text-[var(--text-secondary)]"
      : batteryTempC >= 45
        ? "text-rose-500"
        : batteryTempC >= 40
          ? "text-amber-500"
          : "text-emerald-500";

  const tempLabel =
    batteryTempC === null
      ? "STANDBY"
      : batteryTempC >= 45
        ? "HOT"
        : batteryTempC >= 40
          ? "WARM"
          : "STABLE";

  const batteryCapRatio =
    batteryPct === null ? 0 : Math.min(100, Math.max(0, Math.round(batteryPct)));
  const memRatio =
    memUsedPct === null ? 0 : Math.min(100, Math.max(0, Math.round(memUsedPct)));

  const stageStyle: Record<string, string | number> = {};
  if (staticVisuals) {
    stageStyle["--hud-opacity"] = staticVisuals.hudOpacity;
    stageStyle["--explode"] = staticVisuals.explodeFactor;
    stageStyle["--camera-ext"] = staticVisuals.cameraExtension;
    stageStyle["--climax"] = staticVisuals.climaxFactor;
  }
  stageStyle["--cam-ext-effective"] =
    phaseOverride !== null
      ? phaseOverride
      : staticVisuals !== null
        ? staticVisuals.cameraExtension
        : "var(--camera-ext, 0.45)";

  const ledActive =
    actuatorPhase === "intent_sent" || actuatorPhase === "motor_up";
  const ledError = actuatorPhase === "error";

  const hudLayerOpacity: number | string = staticVisuals
    ? 1 - staticVisuals.explodeFactor
    : "calc(1 - var(--explode, 0))";
  const explodeLayerOpacity: number | string = staticVisuals
    ? staticVisuals.explodeFactor
    : "var(--explode, 0)";
  const climaxLayerOpacity: number | string = hasActiveActuation
    ? 1
    : staticVisuals
      ? staticVisuals.climaxFactor
      : "var(--climax, 0)";

  const { linePath, areaPath } = buildSparklinePoints(loadHistory);
  const traceStages = new Set(pingTrace.map((item) => item.stage));
  const stageSteps: readonly {
    id: "INTENT_SENT" | "MOTOR_UP" | "HOME_RETURN";
    label: string;
  }[] = [
    { id: "INTENT_SENT", label: "INTENT_SENT" },
    { id: "MOTOR_UP", label: "MOTOR_UP" },
    { id: "HOME_RETURN", label: "HOME_RETURN" },
  ];

  const feedRows =
    eventLog.length > 0
      ? eventLog.slice(0, 3)
      : [
          {
            id: 1,
            tag: "TUNNEL",
            detail: "mi9t-pula Zero Trust active",
          },
          {
            id: 2,
            tag: "SQLITE",
            detail: "pings.db · WAL · 90d retention",
          },
          {
            id: 3,
            tag: "MOTOR",
            detail: "am start intent · 60s cooldown",
          },
        ];

  return (
    <div
      data-testid="mi9t-hardware-stage"
      data-actuator-phase={actuatorPhase}
      style={stageStyle as CSSProperties}
      className={`relative mx-auto flex w-full max-w-[360px] flex-col items-center justify-center pt-1 pb-2 select-none ${className}`}
    >
      {/* Blueprint PCB traces & drafting ruler backdrop behind chassis */}
      <svg
        viewBox="0 0 360 520"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full text-[var(--border-hairline)]"
      >
        {/* Corner + drafting crosshairs */}
        <path
          d="M16 24h12M22 18v12M332 24h12M338 18v12M16 492h12M22 486v12M332 492h12M338 486v12"
          stroke="currentColor"
          strokeWidth="1"
          opacity="0.7"
        />
        {/* Left PCB traces + ruler ticks */}
        <path
          d="M52 170H26l-10 10v44M52 240H32M52 310H24l-8 8v38M52 150v220"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
        />
        <circle cx="16" cy="224" r="2" fill="none" stroke="currentColor" strokeWidth="1" />
        <circle cx="16" cy="356" r="2" fill="none" stroke="currentColor" strokeWidth="1" />
        {/* Right PCB traces */}
        <path
          d="M308 165h26l10 10v48M308 250h22M308 320h26l8 8v34M308 150v220"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
        />
        <circle cx="344" cy="223" r="2" fill="none" stroke="currentColor" strokeWidth="1" />
        <circle cx="342" cy="362" r="2" fill="none" stroke="currentColor" strokeWidth="1" />
        {/* Callout leader line to pop-up actuator */}
        <path
          d="M126 54 L148 34 L172 34"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
        />
        <circle cx="126" cy="54" r="2" fill="currentColor" />
      </svg>

      {/* Top-right actuator callout label with clean pop-up headroom */}
      <div className="relative z-10 mb-14 flex w-[256px] items-center justify-between gap-2 font-mono text-[8.5px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
        <span className="truncate">DAVINCI · MI 9T</span>
        <span className="shrink-0 text-[var(--text-secondary)]">
          [POP-UP ACTUATOR — {hasActiveActuation ? "LIVE" : "ARMED"}]
        </span>
      </div>

      {/* Main chassis + motorized pop-up camera assembly */}
      <div className="relative z-10 flex w-[256px] items-center justify-center sm:w-[268px]">
        {/* Pop-up motorized camera assembly emerging above chassis */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-[44px] left-7 h-[46px] w-[52px] overflow-hidden"
        >
          <div
            style={{
              transform:
                "translate3d(0, calc((1 - var(--cam-ext-effective, 0.45)) * 44px), 0)",
            }}
            className="relative flex h-[44px] w-[52px] flex-col items-center justify-center rounded-t-md border border-b-0 border-[var(--border-hairline)] bg-[var(--bg-inset)] pt-1.5 transition-transform duration-300 ease-out"
          >
            {/* Illuminated ring + covered optical lens */}
            <div
              className={`relative flex h-7 w-7 items-center justify-center rounded-full border-2 bg-[var(--bg-card)] transition-colors duration-200 ${
                ledError
                  ? "border-rose-500"
                  : ledActive
                    ? "border-emerald-400"
                    : "border-rose-500/80"
              }`}
            >
              <div className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-inset)]">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    ledActive ? "bg-emerald-400" : "bg-[var(--text-muted)]/60"
                  }`}
                />
              </div>
            </div>
            <span className="mt-0.5 font-mono text-[5.5px] tracking-widest text-[var(--text-muted)]">
              COVERED
            </span>
          </div>
        </div>

        {/* Right-edge hardware buttons */}
        <div
          aria-hidden="true"
          className="absolute -right-[3px] top-16 h-12 w-[3px] rounded-r bg-[var(--border-hairline)]"
        />
        <div
          aria-hidden="true"
          className={`absolute -right-[3px] top-36 h-7 w-[3px] rounded-r ${
            status === "live"
              ? "bg-emerald-500"
              : status === "offline"
                ? "bg-rose-500"
                : "bg-amber-500"
          }`}
        />

        {/* Phone chassis outer frame */}
        <div className="relative h-[402px] w-full overflow-hidden rounded-[26px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2 shadow-sm sm:h-[420px]">
          <div
            aria-hidden="true"
            className="absolute left-7 top-0 h-[2px] w-[52px] bg-[var(--text-muted)]/40"
          />

          {/* Notchless AMOLED screen surface */}
          <div className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[19px] border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3">
            {/* Screen Header: Device + Snapdragon 730 Silicon Die */}
            <div className="relative z-10 flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold tracking-tight text-[var(--text-primary)]">
                  Xiaomi Mi 9T
                </p>
                <p className="font-mono text-[9px] text-[var(--text-muted)]">
                  davinci · 127.0.0.1:3000
                </p>
              </div>

              {/* Miniature Snapdragon 730 silicon chip SVG */}
              <div className="flex shrink-0 items-center gap-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-1.5 py-1">
                <svg viewBox="0 0 24 24" className="h-4 w-4 text-emerald-500" aria-hidden="true">
                  <rect
                    x="5"
                    y="5"
                    width="14"
                    height="14"
                    rx="2"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"
                    stroke="currentColor"
                    strokeWidth="1.2"
                  />
                </svg>
                <span className="font-mono text-[8px] font-semibold leading-tight text-[var(--text-secondary)]">
                  SD730
                </span>
              </div>
            </div>

            {/* Layered Screen Content */}
            <div className="relative my-1.5 flex-1 overflow-hidden">
              {/* Layer A: Live Telemetry Instrumentation (Beats 01, 02, 04) */}
              <div
                style={{ opacity: hudLayerOpacity }}
                className="absolute inset-0 flex flex-col justify-between gap-1.5"
              >
                {/* Load Average Sparkline Box */}
                <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1.5">
                  <div className="flex items-center justify-between font-mono text-[8px] uppercase tracking-wider text-[var(--text-muted)]">
                    <span>LOAD AVERAGE</span>
                    <span className="tabular-nums font-semibold text-emerald-500">
                      {loadAvg1m !== null ? formatLoadAvg(loadAvg1m) : "0.24"}
                    </span>
                  </div>
                  <svg viewBox="0 0 180 34" className="mt-1 h-8 w-full overflow-visible">
                    <line
                      x1="0"
                      y1="8"
                      x2="180"
                      y2="8"
                      stroke="var(--border-hairline)"
                      strokeWidth="0.7"
                    />
                    <line
                      x1="0"
                      y1="17"
                      x2="180"
                      y2="17"
                      stroke="var(--border-hairline)"
                      strokeWidth="0.7"
                    />
                    <line
                      x1="0"
                      y1="26"
                      x2="180"
                      y2="26"
                      stroke="var(--border-hairline)"
                      strokeWidth="0.7"
                    />
                    {areaPath ? (
                      <path d={areaPath} fill="#10b981" fillOpacity="0.14" />
                    ) : null}
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>

                {/* Battery + 80% Charge Cap */}
                <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1.5 font-mono tabular-nums">
                  <div className="flex items-center justify-between text-[8px]">
                    <span className="text-[var(--text-muted)]">BATTERY</span>
                    <span className="font-semibold text-[var(--text-primary)]">
                      {data
                        ? `${formatBatteryPct(batteryPct)} · ${formatBatteryStatus(batteryStatus)}`
                        : "—"}
                    </span>
                  </div>
                  <div className="relative mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-hairline)]">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${batteryCapRatio}%` }}
                    />
                    <div
                      aria-hidden="true"
                      className="absolute top-0 bottom-0 left-[80%] w-[2px] bg-amber-500"
                    />
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[7.5px]">
                    <span className="text-emerald-500">80% CHARGE CAP</span>
                    <span className={tempToneClass}>
                      {data ? `${formatBatteryTemp(batteryTempC)} [${tempLabel}]` : "—"}
                    </span>
                  </div>
                </div>

                {/* Memory + Uptime/Pings */}
                <div className="grid grid-cols-2 gap-1.5 font-mono tabular-nums">
                  <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1.5">
                    <span className="block text-[7.5px] text-[var(--text-muted)]">MEMORY</span>
                    <span className="mt-0.5 block text-[10px] font-semibold text-[var(--text-primary)]">
                      {memUsedGb !== null ? `${memUsedGb} / 6 GB` : "—"}
                    </span>
                    <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[var(--border-hairline)]">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-300"
                        style={{ width: `${memRatio}%` }}
                      />
                    </div>
                  </div>

                  <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1.5">
                    <span className="block text-[7.5px] text-[var(--text-muted)]">UPTIME · PINGS</span>
                    <span className="mt-0.5 block truncate text-[10px] font-semibold text-[var(--text-primary)]">
                      {uptimeSec !== null ? formatUptime(uptimeSec) : "—"}
                    </span>
                    <span className="block text-[8px] font-semibold text-emerald-500">
                      {totalPings !== null ? `${totalPings} pings` : "—"}
                    </span>
                  </div>
                </div>

                {/* Live SSE Events Feed */}
                <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1.5 font-mono">
                  <div className="mb-1 flex items-center justify-between text-[7.5px] uppercase tracking-wider">
                    <span className="flex items-center gap-1 font-semibold text-[var(--text-secondary)]">
                      <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                      <span className={statusMeta.textClass}>{statusMeta.label}</span>
                    </span>
                    <span className="tabular-nums text-[var(--text-muted)]">
                      {cooldownDisplaySec > 0 ? `CD ${formatCooldown(cooldownDisplaySec)}` : "2.5S"}
                    </span>
                  </div>
                  <ul className="space-y-0.5 text-[7.5px]">
                    {feedRows.map((row) => (
                      <li key={row.id} className="flex items-center gap-1.5 truncate">
                        <span className="h-1 w-1 shrink-0 rounded-full bg-emerald-500" />
                        <span className="shrink-0 font-semibold text-[var(--text-secondary)]">
                          {row.tag}
                        </span>
                        <span className="truncate text-[var(--text-muted)]">{row.detail}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Layer B: Beat 03 Exploded 4-Node Pipeline */}
              <div
                style={{ opacity: explodeLayerOpacity }}
                className="pointer-events-none absolute inset-0 flex flex-col justify-between bg-[var(--bg-inset)]"
              >
                <div className="flex items-center justify-between font-mono text-[8.5px] uppercase tracking-wider text-emerald-500">
                  <span>EXPLODED PIPELINE</span>
                  <span>4 NODES</span>
                </div>

                <ol className="relative flex flex-1 flex-col justify-center gap-1.5 py-1">
                  {ARCHITECTURE_NODES.map((node, idx) => {
                    const isHighlighted = highlightedNodeId === node.id;
                    return (
                      <li key={node.id} className="relative">
                        <div
                          className={`rounded border px-2 py-1.5 transition-colors duration-200 ${
                            isHighlighted
                              ? "border-emerald-500 bg-[var(--bg-card)]"
                              : "border-[var(--border-hairline)] bg-[var(--bg-card)]/90"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 font-mono text-[8px]">
                            <span className="font-semibold text-emerald-500">
                              {node.step}
                            </span>
                            <span className="truncate text-[var(--text-muted)]">
                              {node.subtitle}
                            </span>
                          </div>
                          <p className="truncate text-[10px] font-semibold text-[var(--text-primary)]">
                            {node.title}
                          </p>
                        </div>
                        {idx < ARCHITECTURE_NODES.length - 1 ? (
                          <div
                            aria-hidden="true"
                            className="mx-auto h-1.5 w-[1px] bg-emerald-500/50"
                          />
                        ) : null}
                      </li>
                    );
                  })}
                </ol>
              </div>
            </div>

            {/* Bottom Bezel Footer */}
            <div className="relative z-10 flex items-center justify-between border-t border-[var(--border-hairline)] pt-1.5 font-mono text-[7.5px] text-[var(--text-muted)]">
              <span>XIAOMI MI 9T (DAVINCI)</span>
              <span>TERMUX · NODE 22</span>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="mx-auto mt-1 h-[2px] w-7 rounded-full bg-[var(--border-hairline)]"
          />
        </div>
      </div>

      {/* Live Actuator Path Bar (synchronized with Beat 04 climax & real SSE pingTrace) */}
      <div
        style={{
          opacity: climaxLayerOpacity,
        }}
        className="relative z-10 mt-2.5 w-[268px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-2 font-mono text-[8.5px] tabular-nums"
      >
        <div className="mb-1.5 flex items-center justify-between uppercase tracking-wider text-[var(--text-muted)]">
          <span>Hardware Actuator Path</span>
          <span
            className={
              actuatorPhase === "error"
                ? "text-rose-400"
                : hasActiveActuation
                  ? "text-emerald-400"
                  : "text-[var(--text-muted)]"
            }
          >
            {actuatorPhase === "idle" ? "STANDBY" : actuatorPhase.toUpperCase()}
          </span>
        </div>

        <ol className="grid grid-cols-3 gap-1">
          {stageSteps.map((step) => {
            const isDone = traceStages.has(step.id);
            const isCurrent =
              (actuatorPhase === "intent_sent" && step.id === "INTENT_SENT") ||
              (actuatorPhase === "motor_up" && step.id === "MOTOR_UP") ||
              (actuatorPhase === "home_return" && step.id === "HOME_RETURN");
            return (
              <li
                key={step.id}
                className={`rounded border px-1 py-1 text-center text-[7.5px] transition-colors ${
                  isCurrent
                    ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                    : isDone
                      ? "border-emerald-500/40 bg-[var(--bg-inset)] text-emerald-400"
                      : "border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-muted)]"
                }`}
              >
                {step.label}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
