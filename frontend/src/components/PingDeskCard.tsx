import { useEffect, useState, type FormEvent } from "react";
import {
  BOOKING_URL,
  DEMO_VIDEO_URL,
  PHONE_CLOUD_ACTUATOR_URL,
  SITE_URL,
} from "../data/profile";
import { pingDesk } from "../lib/apiClient";
import { trackEvent } from "../lib/analytics";
import { formatCooldown } from "../lib/format";
import { useOsStore } from "../stores/useOsStore";
import { useTelemetryStore } from "../stores/useTelemetryStore";
import {
  DEFAULT_COOLDOWN_SEC,
  NOTE_MAX_LENGTH,
  SENDER_MAX_LENGTH,
  type DeskStatus,
  type PingIntent,
  type PingTraceStatus,
} from "../types/api";
import {
  AlertTriangleIcon,
  ArrowUpRightIcon,
  CalendarIcon,
  CameraIcon,
  CheckCircleIcon,
  CheckIcon,
  CopyIcon,
} from "./Icons";

type FeedbackState =
  | { kind: "idle" }
  | {
      kind: "success";
      message: string;
      pingId?: string;
      telegramSent?: boolean;
      entryHash?: string;
    }
  | { kind: "cooldown"; message: string }
  | { kind: "ip_limited"; message: string }
  | { kind: "error"; message: string };

const DESK_STATUS_META: Record<DeskStatus, { label: string; className: string }> = {
  at_desk: { label: "At Desk in Pula", className: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" },
  coding: { label: "Coding · Pula", className: "border-sky-500/40 bg-sky-500/10 text-sky-300" },
  away: { label: "Away from Desk", className: "border-amber-500/40 bg-amber-500/10 text-amber-300" },
  quiet: { label: "Quiet Hours", className: "border-white/20 bg-white/5 text-[var(--text-muted)]" },
};

const ACK_WINDOW_MS = 90_000;

function createClientTraceId(): string {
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

function isPulaAfterHours(): boolean {
  try {
    const hourStr = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Zagreb",
      hour: "2-digit",
      hour12: false,
    }).format(new Date());
    const hour = Number(hourStr);
    return Number.isFinite(hour) && (hour < 8 || hour >= 22);
  } catch {
    return false;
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
  const [intent, setIntent] = useState<PingIntent>("testing");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState>({ kind: "idle" });
  const [ackWindowOpen, setAckWindowOpen] = useState(false);
  const [ackTimedOut, setAckTimedOut] = useState(false);
  const [copiedReceipt, setCopiedReceipt] = useState<"link" | "share" | null>(null);

  const roleLens = useOsStore((s) => s.roleLens);
  const activeBrief = useOsStore((s) => s.activeBrief);
  const cooldownDisplaySec = useTelemetryStore((s) => s.cooldownDisplaySec);
  const ipRateLimitMessage = useTelemetryStore((s) => s.ipRateLimitMessage);
  const ipPingsLimit = useTelemetryStore((s) => s.ipPingsLimit);
  const ipPingsRemaining = useTelemetryStore((s) => s.ipPingsRemaining);
  const ipRateLimitResetSec = useTelemetryStore((s) => s.ipRateLimitResetSec);
  const totalPings = useTelemetryStore((s) => s.data?.totalPings ?? null);
  const activePingPop = useTelemetryStore((s) => s.data?.activePingPop ?? null);
  const deskStatus = useTelemetryStore((s) => s.deskStatus);
  const connectionStatus = useTelemetryStore((s) => s.status);
  const failoverMode = useTelemetryStore((s) => s.failoverMode);
  const pingTrace = useTelemetryStore((s) => s.pingTrace);
  const pingAck = useTelemetryStore((s) => s.pingAck);
  const pingAckDismissed = useTelemetryStore((s) => s.pingAckDismissed);
  const setCooldownDisplaySec = useTelemetryStore((s) => s.setCooldownDisplaySec);
  const applyPingQuota = useTelemetryStore((s) => s.applyPingQuota);
  const setIpRateLimitMessage = useTelemetryStore((s) => s.setIpRateLimitMessage);
  const beginPingTrace = useTelemetryStore((s) => s.beginPingTrace);
  const reconcilePingTrace = useTelemetryStore((s) => s.reconcilePingTrace);
  const reopenPingAck = useTelemetryStore((s) => s.reopenPingAck);

  useEffect(() => {
    if (feedback.kind !== "success") {
      setAckWindowOpen(false);
      setAckTimedOut(false);
      return;
    }
    setAckWindowOpen(true);
    setAckTimedOut(false);
    const timer = setTimeout(() => {
      setAckWindowOpen(false);
      setAckTimedOut(true);
    }, ACK_WINDOW_MS);
    return () => clearTimeout(timer);
  }, [feedback]);

  const isCooldownActive = cooldownDisplaySec > 0;
  const isIpLimited = ipRateLimitMessage !== null || ipPingsRemaining === 0;
  const isDisabled = isSubmitting || isCooldownActive || isIpLimited || failoverMode;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isDisabled) return;

    const traceId = createClientTraceId();
    beginPingTrace(traceId);
    setAckWindowOpen(false);
    setAckTimedOut(false);
    setIsSubmitting(true);
    setFeedback({ kind: "idle" });

    try {
      const result = await pingDesk({
        sender,
        note,
        traceId,
        intent,
        lens: roleLens,
        briefCode: activeBrief?.code,
      });

      switch (result.kind) {
        case "success":
          if (result.pingId) {
            reconcilePingTrace(result.pingId, result.trace ?? []);
          }
          if (result.ipQuota) {
            applyPingQuota(result.ipQuota);
          }
          setFeedback({
            kind: "success",
            message: result.message,
            pingId: result.pingId,
            telegramSent: result.telegramSent,
            entryHash: result.entryHash,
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
          if (result.ipQuota) {
            applyPingQuota(result.ipQuota);
            setIpRateLimitMessage(result.error, result.ipQuota.resetSec);
          } else {
            setIpRateLimitMessage(result.error);
          }
          setFeedback({
            kind: "ip_limited",
            message: result.error,
          });
          break;

        case "edge_failover": {
          const latestState = useTelemetryStore.getState();
          const confirmedStages = new Set([
            "MOTOR_UP",
            "HOME_RETURN",
            "TELEGRAM_OK",
            "TELEGRAM_SKIP",
          ]);
          const actuatedViaTrace =
            (latestState.activeTraceId === traceId || latestState.activePingId !== null) &&
            latestState.pingTrace.some((entry) => confirmedStages.has(entry.stage));
          if (actuatedViaTrace) {
            setFeedback({
              kind: "success",
              message: "Camera raised on Matej’s desk in Pula!",
            });
            setSender("");
            setNote("");
            setCooldownDisplaySec(
              Math.max(latestState.cooldownDisplaySec, DEFAULT_COOLDOWN_SEC),
            );
          } else if (latestState.status === "live") {
            setFeedback({
              kind: "error",
              message:
                "Edge proxy timed out waiting for the actuator response. The Mi 9T is still online — check the trace above before trying again.",
            });
          } else {
            setFeedback({
              kind: "error",
              message:
                "Mi 9T origin is currently unreachable. Live hardware actuation is temporarily unavailable.",
            });
          }
          break;
        }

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
    buttonLabel =
      ipRateLimitResetSec > 0
        ? `Desk Camera Limit Reached · ${formatCooldown(ipRateLimitResetSec)}`
        : "Desk Camera Limit Reached";
  } else if (isCooldownActive) {
    buttonLabel = `Motor Cooling Down · ${formatCooldown(cooldownDisplaySec)}`;
  }

  const showTracePanel = isSubmitting || pingTrace.length > 0;
  const afterHours = isPulaAfterHours();
  const showBookingFallback =
    feedback.kind === "success" && !pingAck && (afterHours || ackTimedOut);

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
              Ping My Desk
            </h2>
            {deskStatus ? (
              <span
                className={`rounded border px-1.5 py-0.5 font-mono text-[8.5px] ${DESK_STATUS_META[deskStatus].className}`}
              >
                {DESK_STATUS_META[deskStatus].label}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-[10.5px] leading-relaxed text-[var(--text-muted)]">
            Click to physically pop the camera on my 2019 Xiaomi Mi 9T in Croatia for 3.5s and alert
            my Telegram. Lens covered, mic blocked.
          </p>
          {DEMO_VIDEO_URL ? (
            <a
              href={DEMO_VIDEO_URL}
              target="_blank"
              rel="noreferrer"
              className="mt-1.5 inline-flex items-center gap-1 font-mono text-[9.5px] font-semibold text-emerald-400 hover:underline"
            >
              <span>Watch real desk clip</span>
              <ArrowUpRightIcon className="h-2.5 w-2.5" />
            </a>
          ) : null}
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
        {/* Intent Switcher */}
        <div
          role="group"
          aria-label="Ping intent"
          className="grid grid-cols-2 gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-1 font-mono text-[10px]"
        >
          <button
            type="button"
            aria-pressed={intent === "testing"}
            onClick={() => setIntent("testing")}
            className={`cursor-pointer rounded py-1 transition-colors ${
              intent === "testing"
                ? "bg-[var(--bg-card)] font-semibold text-[var(--text-primary)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
            }`}
          >
            Just testing
          </button>
          <button
            type="button"
            aria-pressed={intent === "hiring"}
            onClick={() => setIntent("hiring")}
            className={`cursor-pointer rounded py-1 transition-colors ${
              intent === "hiring"
                ? "bg-emerald-500/15 font-semibold text-emerald-300"
                : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
            }`}
          >
            Hiring / Interview
          </button>
        </div>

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
            placeholder={
              intent === "hiring" ? "Hiring Mgr @ [Company]" : "Anonymous Recruiter"
            }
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
            placeholder={
              intent === "hiring"
                ? "Hiring Sr FE @ [Company] — reply to name@co.com"
                : "Checking in from [Company] — loved the Mi 9T setup."
            }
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
          <span>
            {activePingPop ? `Lock held via [${activePingPop}]` : "60s global cooldown"}
          </span>
          <span className={ipPingsRemaining === 0 ? "text-amber-300" : undefined}>
            {ipPingsRemaining !== null && ipPingsLimit !== null
              ? ipPingsRemaining === 0
                ? `0/${ipPingsLimit} left${
                    ipRateLimitResetSec > 0
                      ? ` · resets ${formatCooldown(ipRateLimitResetSec)}`
                      : ""
                  }`
                : `${ipPingsRemaining}/${ipPingsLimit} left (15m)`
              : "2 pings / 15m per IP"}
          </span>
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

          {feedback.kind === "success" && feedback.entryHash ? (
            <div className="mt-2 space-y-1.5 border-t border-[var(--border-hairline)] pt-1.5">
              <p className="truncate text-[9px] text-emerald-400/90 tabular-nums">
                Ed25519 receipt #{feedback.entryHash.slice(0, 14)}…
              </p>
              {feedback.pingId ? (
                <div className="flex flex-wrap items-center gap-1.5 text-[9px]">
                  <button
                    type="button"
                    onClick={() => {
                      const url = `${SITE_URL}/r/${encodeURIComponent(feedback.pingId!)}`;
                      void navigator.clipboard?.writeText(url).then(() => {
                        setCopiedReceipt("link");
                        setTimeout(() => setCopiedReceipt(null), 1800);
                      });
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-emerald-300 hover:border-emerald-400"
                  >
                    {copiedReceipt === "link" ? (
                      <CheckIcon className="h-2.5 w-2.5" />
                    ) : (
                      <CopyIcon className="h-2.5 w-2.5" />
                    )}
                    <span>{copiedReceipt === "link" ? "Link Copied" : "Copy Receipt Link"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const url = `${SITE_URL}/r/${encodeURIComponent(feedback.pingId!)}`;
                      const text = `I just physically popped the camera on a 2019 Xiaomi Mi 9T in Croatia! Ed25519-signed receipt: ${url}`;
                      void navigator.clipboard?.writeText(text).then(() => {
                        setCopiedReceipt("share");
                        setTimeout(() => setCopiedReceipt(null), 1800);
                      });
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-1.5 py-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    {copiedReceipt === "share" ? (
                      <CheckIcon className="h-2.5 w-2.5 text-emerald-400" />
                    ) : (
                      <CopyIcon className="h-2.5 w-2.5" />
                    )}
                    <span>{copiedReceipt === "share" ? "Blurb Copied" : "Share"}</span>
                  </button>
                  <a
                    href={`/r/${encodeURIComponent(feedback.pingId)}`}
                    className="inline-flex items-center gap-0.5 text-emerald-400 underline underline-offset-2 hover:text-emerald-300"
                  >
                    <span>Open Receipt</span>
                    <ArrowUpRightIcon className="h-2.5 w-2.5" />
                  </a>
                </div>
              ) : null}
            </div>
          ) : null}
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
                  {pingAck ? (
                    <>
                      Stepper motor actuated and acknowledged live.
                      {pingAckDismissed ? (
                        <>
                          {" "}
                          <button
                            type="button"
                            onClick={reopenPingAck}
                            className="cursor-pointer font-mono font-semibold text-emerald-200 underline underline-offset-2 hover:text-white"
                          >
                            View reply
                          </button>
                        </>
                      ) : null}
                    </>
                  ) : ackWindowOpen ? (
                    `Delivered to Telegram · Pula time ${formatPulaTime()} — if Matej is at his desk, a quick-reply can appear here.`
                  ) : (
                    "Delivered to Matej's Telegram in Pula."
                  )}
                </p>
              </div>
            </div>

            {showBookingFallback ? (
              <div
                role="status"
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-2.5 text-[10.5px]"
              >
                <p className="text-[var(--text-secondary)]">
                  {afterHours
                    ? `${formatPulaTime()} in Pula — Matej is likely away from his desk.`
                    : "Matej may be away from his desk right now."}{" "}
                  {BOOKING_URL
                    ? "Grab a 15-min slot directly:"
                    : "Reach out directly by email:"}
                </p>
                {BOOKING_URL ? (
                  <a
                    href={BOOKING_URL}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => trackEvent("external_link", "ping-afk-book")}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 font-mono text-[10px] font-semibold text-emerald-300 hover:border-emerald-400"
                  >
                    <CalendarIcon className="h-3 w-3" />
                    <span>Book 15-Min Intro</span>
                    <ArrowUpRightIcon className="h-3 w-3" />
                  </a>
                ) : (
                  <a
                    href="mailto:mat.zgela@gmail.com"
                    className="mt-1.5 inline-block font-mono text-[10px] text-emerald-400 underline underline-offset-2"
                  >
                    mat.zgela@gmail.com
                  </a>
                )}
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
            <p className="tabular-nums">
              {feedback.kind === "ip_limited"
                ? `${feedback.message}${
                    ipRateLimitResetSec > 0
                      ? ` Resets in ${formatCooldown(ipRateLimitResetSec)}.`
                      : ""
                  }`
                : `Desk camera rate limit reached for this network (${ipPingsLimit ?? 2} pings / 15 min). ${
                    ipRateLimitResetSec > 0
                      ? `Ready again in ${formatCooldown(ipRateLimitResetSec)}.`
                      : "Please try again shortly."
                  }`}
            </p>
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
