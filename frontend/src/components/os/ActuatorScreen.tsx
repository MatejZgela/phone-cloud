import { Suspense, lazy } from "react";
import { formatBatteryTemp, formatCooldown } from "../../lib/format";
import { useTelemetryStore } from "../../stores/useTelemetryStore";
import { PingDeskCard } from "../PingDeskCard";

const SignedLedgerPanel = lazy(() =>
  import("../SignedLedgerPanel").then((m) => ({ default: m.SignedLedgerPanel })),
);

export function ActuatorScreen() {
  const data = useTelemetryStore((s) => s.data);
  const failoverMode = useTelemetryStore((s) => s.failoverMode);
  const cooldownDisplaySec = useTelemetryStore((s) => s.cooldownDisplaySec);
  const ipPingsLimit = useTelemetryStore((s) => s.ipPingsLimit);
  const ipPingsRemaining = useTelemetryStore((s) => s.ipPingsRemaining);
  const ipRateLimitMessage = useTelemetryStore((s) => s.ipRateLimitMessage);
  const ipRateLimitResetSec = useTelemetryStore((s) => s.ipRateLimitResetSec);
  const pingTrace = useTelemetryStore((s) => s.pingTrace);
  const pingAck = useTelemetryStore((s) => s.pingAck);
  const hardwareCameraPhase = useTelemetryStore((s) => s.hardwareCameraPhase);

  const isRising =
    hardwareCameraPhase === "intent_sent" || hardwareCameraPhase === "motor_up";
  const isRetracting = hardwareCameraPhase === "home_return";
  const isError = hardwareCameraPhase === "error";
  const isIpLimited = ipRateLimitMessage !== null || ipPingsRemaining === 0;

  const phaseLabel =
    hardwareCameraPhase === "motor_up"
      ? "MOTOR_UP · HOLDING 3500ms"
      : hardwareCameraPhase === "intent_sent"
        ? "INTENT_SENT · RISING"
        : hardwareCameraPhase === "home_return"
          ? "HOME_RETURN · RETRACTING"
          : hardwareCameraPhase === "error"
            ? "ACTUATOR_ERROR"
            : "STANDBY · RETRACTED";

  const statusDotClass = isRising
    ? "bg-rose-500 animate-pulse"
    : isRetracting || cooldownDisplaySec > 0 || isIpLimited
      ? "bg-amber-500"
      : isError
        ? "bg-rose-500"
        : "bg-emerald-500";

  const phaseTextClass = isRising
    ? "font-semibold text-rose-400"
    : isRetracting
      ? "font-semibold text-amber-400"
      : isError
        ? "font-semibold text-rose-400"
        : "font-semibold text-emerald-400";

  const batteryTempText = data ? formatBatteryTemp(data.batteryTempC) : "—";
  const cooldownText =
    cooldownDisplaySec > 0
      ? `CD ${formatCooldown(cooldownDisplaySec)}`
      : isIpLimited
        ? ipRateLimitResetSec > 0
          ? `LIMIT ${formatCooldown(ipRateLimitResetSec)}`
          : `0/${ipPingsLimit ?? 2} LEFT`
        : "READY";

  const hasTelegramOk = pingTrace.some((item) => item.stage === "TELEGRAM_OK");
  const hasTelegramSkip = pingTrace.some((item) => item.stage === "TELEGRAM_SKIP");

  const bot1Status = pingAck
    ? { label: "ACK RECEIVED", color: "text-emerald-400" }
    : hasTelegramOk
      ? { label: "ALERT SENT", color: "text-emerald-400" }
      : hasTelegramSkip
        ? { label: "SKIPPED", color: "text-amber-400" }
        : { label: "ARMED", color: "text-emerald-400" };

  return (
    <div className="os-scroll-hidden h-full w-full space-y-2.5 px-3 py-2.5">
      {/* Compact Hardware Actuator Status Strip */}
      <section
        aria-label="Xiaomi Mi 9T actuator hardware status"
        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 font-mono"
      >
        <div className="flex items-center justify-between gap-2 text-[9.5px] uppercase tracking-wider">
          <span
            title="Reflects server-side Android OS intent dispatch timing, not a physical motor position sensor"
            className={`inline-flex items-center gap-1.5 ${phaseTextClass}`}
          >
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDotClass}`} />
            <span>{phaseLabel}</span>
          </span>
          <span
            className={`tabular-nums ${
              cooldownDisplaySec > 0 || isIpLimited ? "text-amber-400" : "text-emerald-400"
            }`}
          >
            {cooldownText}
          </span>
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-1.5 text-[9px] tabular-nums text-[var(--text-muted)]">
          <span>TEMP {batteryTempText}</span>
          <span>OS INTENT TRACE · LENS COVERED · MIC OFF</span>
        </div>
      </section>

      <PingDeskCard />

      {/* Dual Telegram Bot Status */}
      <section
        aria-label="Dual Telegram bot status"
        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5 font-mono text-[10px]"
      >
        <p className="mb-1.5 text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
          Dual Telegram Integration
        </p>
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[var(--text-secondary)]">Bot #1 · Desk Pings &amp; Replies</span>
            <span className={`font-semibold ${bot1Status.color}`}>{bot1Status.label}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[var(--text-secondary)]">Bot #2 · Daily Digest (20:00)</span>
            <span className="font-semibold text-emerald-400">SCHEDULED</span>
          </div>
        </div>
      </section>

      {!failoverMode ? (
        <Suspense fallback={null}>
          <SignedLedgerPanel />
        </Suspense>
      ) : null}
    </div>
  );
}
