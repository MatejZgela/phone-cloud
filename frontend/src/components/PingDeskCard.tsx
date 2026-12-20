import { useEffect, useState, type FormEvent } from "react";
import { PHONE_CLOUD_ACTUATOR_URL } from "../data/profile";
import { pingDesk } from "../lib/apiClient";
import { formatCooldown } from "../lib/format";
import { useTelemetryStore } from "../stores/useTelemetryStore";
import {
  DEFAULT_COOLDOWN_SEC,
  NOTE_MAX_LENGTH,
  SENDER_MAX_LENGTH,
  type PingTraceStatus,
} from "../types/api";
import {
  AlertTriangleIcon,
  ArrowUpRightIcon,
  CameraIcon,
  CheckCircleIcon,
} from "./Icons";

type FeedbackState =
  | { kind: "idle" }
  | { kind: "success"; message: string; telegramSent?: boolean }
  | { kind: "cooldown"; message: string }
  | { kind: "ip_limited"; message: string }
  | { kind: "error"; message: string };

const ACK_WINDOW_MS = 90_000;

function createClientPingId(): string {
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    const bytes = new Uint8Array(6);
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return Math.random().toString(16).slice(2, 14).padEnd(12, "0");
}

function formatPulaTime(isoString?: string): string {
  const date = isoString ? new Date(isoString) : new Date();
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Zagreb",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(safeDate);
  } catch {
    return safeDate.toISOString().slice(11, 16);
  }
}

function formatTraceMs(elapsedMs: number): string {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return "+0ms";
  return `+${Math.round(elapsedMs)}ms`;
}

function traceDotClass(status: PingTraceStatus): string {
  switch (status) {
    case "ok":
      return "bg-emerald-500";
    case "warn":
      return "bg-amber-500";
    case "error":
      return "bg-rose-500";
  }
}

export function PingDeskCard() {
  const [sender, setSender] = useState("");
  const [note, setNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState>({ kind: "idle" });
  const [ackWindowOpen, setAckWindowOpen] = useState(false);

  const cooldownDisplaySec = useTelemetryStore((s) => s.cooldownDisplaySec);
  const ipRateLimitMessage = useTelemetryStore((s) => s.ipRateLimitMessage);
  const totalPings = useTelemetryStore((s) => s.data?.totalPings ?? null);
  const connectionStatus = useTelemetryStore((s) => s.status);
  const failoverMode = useTelemetryStore((s) => s.failoverMode);
  const pingTrace = useTelemetryStore((s) => s.pingTrace);
  const pingAck = useTelemetryStore((s) => s.pingAck);
  const setCooldownDisplaySec = useTelemetryStore((s) => s.setCooldownDisplaySec);
  const setIpRateLimitMessage = useTelemetryStore((s) => s.setIpRateLimitMessage);
  const beginPingTrace = useTelemetryStore((s) => s.beginPingTrace);
  const reconcilePingTrace = useTelemetryStore((s) => s.reconcilePingTrace);

  useEffect(() => {
    if (feedback.kind !== "success") {
      setAckWindowOpen(false);
      return;
    }
    setAckWindowOpen(true);
    const timer = setTimeout(() => {
      setAckWindowOpen(false);
    }, ACK_WINDOW_MS);
    return () => clearTimeout(timer);
  }, [feedback]);

  const isCooldownActive = cooldownDisplaySec > 0;
  const isIpLimited = ipRateLimitMessage !== null;
  const isDisabled = isSubmitting || isCooldownActive || isIpLimited || failoverMode;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isDisabled) return;

    const pingId = createClientPingId();
    beginPingTrace(pingId);
    setAckWindowOpen(false);
    setIsSubmitting(true);
    setFeedback({ kind: "idle" });

    try {
      const result = await pingDesk({ sender, note, pingId });

      switch (result.kind) {
        case "success":
          if (result.trace && result.trace.length > 0) {
            reconcilePingTrace(result.pingId ?? pingId, result.trace);
          }
          setFeedback({
            kind: "success",
            message: result.message,
            telegramSent: result.telegramSent,
          });
          setSender("");
          setNote("");
          setCooldownDisplaySec(DEFAULT_COOLDOWN_SEC);
          break;

        case "cooldown":
          setCooldownDisplaySec(result.retryAfterSec);
          setFeedback({
            kind: "cooldown",
            message: `${result.error}. Ready again in ${formatCooldown(result.retryAfterSec)}.`,
          });
          break;

        case "ip_rate_limited":
          setIpRateLimitMessage(result.error);
          setFeedback({
            kind: "ip_limited",
            message: result.error,
          });
          break;

        case "server_error":
          setFeedback({
            kind: "error",
            message: result.detail ? `${result.error}: ${result.detail}` : result.error,
          });
          break;

        case "network_error":
          setFeedback({
            kind: "error",
            message: result.error,
          });
          break;
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  let buttonLabel = "Ping Matej's Desk";
  if (failoverMode) {
    buttonLabel = "Mi 9T Offline · Edge Failover";
  } else if (isSubmitting) {
    buttonLabel = "Actuating Pop-up Camera…";
  } else if (isIpLimited) {
    buttonLabel = "Desk Camera Limit Reached";
  } else if (isCooldownActive) {
    buttonLabel = `Motor Cooling Down · ${formatCooldown(cooldownDisplaySec)}`;
  }

  const showTracePanel = isSubmitting || pingTrace.length > 0;

  return (
    <section
      id="ping"
      aria-labelledby="ping-desk-heading"
      className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3"
    >
      <div className="flex items-start justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <CameraIcon className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <h2
              id="ping-desk-heading"
              className="text-xs font-semibold tracking-tight text-[var(--text-primary)]"
            >
              Physical Desk Actuator
            </h2>
          </div>
          <p className="mt-1 text-[10.5px] leading-relaxed text-[var(--text-muted)]">
            Raises the motorized front pop-up camera on my Xiaomi Mi 9T in Pula for 3.5s and sends a
            Telegram alert. Lens covered, mic blocked.
          </p>
        </div>

        <div className="shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 py-1 text-right font-mono tabular-nums">
          <div className="text-[8.5px] uppercase tracking-wider text-[var(--text-muted)]">
            Total
          </div>
          <div className="text-[11px] font-semibold text-[var(--text-primary)]">
            {totalPings !== null ? totalPings : "—"}
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-2.5 space-y-2.5">
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label
              htmlFor="ping-sender"
              className="text-[11px] font-medium text-[var(--text-secondary)]"
            >
              Your name or company <span className="text-[var(--text-muted)]">(optional)</span>
            </label>
            <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
              {sender.length}/{SENDER_MAX_LENGTH}
            </span>
          </div>
          <input
            id="ping-sender"
            name="sender"
            type="text"
            maxLength={SENDER_MAX_LENGTH}
            value={sender}
            onChange={(e) => setSender(e.target.value)}
            placeholder="Anonymous Recruiter"
            disabled={isSubmitting}
            className="min-h-[40px] w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] disabled:opacity-60"
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label
              htmlFor="ping-note"
              className="text-[11px] font-medium text-[var(--text-secondary)]"
            >
              Short note <span className="text-[var(--text-muted)]">(optional)</span>
            </label>
            <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
              {note.length}/{NOTE_MAX_LENGTH}
            </span>
          </div>
          <textarea
            id="ping-note"
            name="note"
            rows={2}
            maxLength={NOTE_MAX_LENGTH}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Checking in from [Company] — loved the Mi 9T setup."
            disabled={isSubmitting}
            className="w-full resize-none rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] disabled:opacity-60"
          />
        </div>

        <button
          type="submit"
          disabled={isDisabled}
          className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2.5 font-mono text-xs font-semibold text-white tabular-nums transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:border disabled:border-[var(--border-hairline)] disabled:bg-[var(--bg-inset)] disabled:text-[var(--text-muted)]"
        >
          <CameraIcon className="h-3.5 w-3.5 shrink-0" />
          <span>{buttonLabel}</span>
        </button>

        <div className="flex items-center justify-between font-mono text-[9.5px] text-[var(--text-muted)] tabular-nums">
          <span>60s global cooldown</span>
          <span>2 pings / 15m per IP</span>
        </div>
      </form>

      {showTracePanel ? (
        <div
          aria-label="Hardware actuation trace"
          className="mt-2.5 rounded-lg border border-[var(--border-hairline)] bg-[#06080a] p-2.5 font-mono text-[10px]"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-1">
            <span className="text-[9.5px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Actuation Trace
            </span>
            <a
              href={PHONE_CLOUD_ACTUATOR_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[9.5px] text-[var(--text-muted)] hover:text-emerald-400"
            >
              <span>Inspect server.js</span>
              <ArrowUpRightIcon className="h-2.5 w-2.5" />
            </a>
          </div>

          <ol className="space-y-1 tabular-nums">
            {pingTrace.length === 0 ? (
              <li className="flex items-center gap-1.5 text-[var(--text-muted)]">
                <span className="w-11 shrink-0 text-right">+0ms</span>
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500 animate-pulse" />
                <span className="font-semibold text-[var(--text-secondary)]">DISPATCH</span>
                <span title="Sending POST /api/ping-desk…" className="truncate">
                  Sending POST /api/ping-desk…
                </span>
              </li>
            ) : (
              pingTrace.map((entry) => (
                <li key={entry.stage} className="flex items-start gap-1.5">
                  <span className="w-11 shrink-0 text-right text-[var(--text-muted)]">
                    {formatTraceMs(entry.elapsedMs)}
                  </span>
                  <span
                    className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${traceDotClass(entry.status)}`}
                  />
                  <span className="shrink-0 font-semibold text-[var(--text-primary)]">
                    {entry.stage}
                  </span>
                  <span className="text-[var(--text-muted)]">{entry.detail}</span>
                </li>
              ))
            )}
          </ol>
        </div>
      ) : null}

      <div aria-live="polite" className="mt-2.5 space-y-2">
        {feedback.kind === "success" ? (
          <>
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-300"
            >
              <CheckCircleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{feedback.message}</p>
                <p className="mt-0.5 text-[10px] opacity-85">
                  {pingAck
                    ? "Stepper motor actuated and acknowledged live."
                    : ackWindowOpen
                      ? `Delivered to Telegram · Pula time ${formatPulaTime()} — if Matej is at his desk, a quick-reply can appear here.`
                      : "Delivered to Matej's Telegram in Pula."}
                </p>
              </div>
            </div>

            {pingAck ? (
              <div
                role="status"
                className="rounded-lg border border-emerald-500/40 bg-[var(--bg-inset)] p-2.5 text-[11px]"
              >
                <div className="flex items-center justify-between gap-2 font-mono text-[9.5px] uppercase tracking-wider text-emerald-400">
                  <span>{pingAck.label}</span>
                  <span className="tabular-nums text-[var(--text-muted)]">
                    {formatPulaTime(pingAck.ackedAt)} Pula
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--text-primary)]">{pingAck.reply}</p>
              </div>
            ) : null}
          </>
        ) : null}

        {feedback.kind === "cooldown" || (feedback.kind === "idle" && isCooldownActive) ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-300"
          >
            <AlertTriangleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <p className="tabular-nums">
              {feedback.kind === "cooldown"
                ? feedback.message
                : `Hardware motor cooling down. Ready again in ${formatCooldown(cooldownDisplaySec)}.`}
            </p>
          </div>
        ) : null}

        {feedback.kind === "ip_limited" || (feedback.kind === "idle" && isIpLimited) ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-300"
          >
            <AlertTriangleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <p>{feedback.kind === "ip_limited" ? feedback.message : ipRateLimitMessage}</p>
          </div>
        ) : null}

        {feedback.kind === "error" ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-[11px] text-rose-300"
          >
            <AlertTriangleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
            <p>{feedback.message}</p>
          </div>
        ) : null}

        {failoverMode ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] text-amber-300"
          >
            <AlertTriangleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <p>
              Viewing the static edge failover mirror while the Xiaomi Mi 9T in Pula is temporarily
              offline. Hardware actuation and live telemetry are paused, while the portfolio and CV
              remain fully available.
            </p>
          </div>
        ) : null}

        {feedback.kind === "idle" &&
        !failoverMode &&
        !isCooldownActive &&
        !isIpLimited &&
        connectionStatus === "offline" ? (
          <p className="font-mono text-[10px] text-rose-400">
            Browser reports offline—hardware request requires network connectivity.
          </p>
        ) : null}
      </div>

      <details className="mt-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-2 text-[11px]">
        <summary className="cursor-pointer select-none font-mono text-[10px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
          Why no live camera feed?
        </summary>
        <p className="mt-1.5 leading-relaxed text-[10.5px] text-[var(--text-muted)]">
          By design: the Mi 9T sits on a home desk in Pula with its lens physically covered and mic
          blocked system-wide for home privacy and GDPR, served over residential upload bandwidth
          with strict motor-wear limits (and Android 17 blocks background capture). Instead of a
          webcam, you get the live server-side OS intent trace above, optional Telegram replies, and{" "}
          <a
            href={PHONE_CLOUD_ACTUATOR_URL}
            target="_blank"
            rel="noreferrer"
            className="font-mono text-[var(--text-primary)] underline decoration-[var(--border-hairline)] underline-offset-2 hover:text-emerald-400"
          >
            server.js actuator code
          </a>
          .
        </p>
      </details>
    </section>
  );
}
