import { trackEvent } from "../lib/analytics";
import { useTelemetryStore } from "../stores/useTelemetryStore";
import { isSafeHttpsUrl } from "../types/api";
import { ArrowUpRightIcon, CalendarIcon, TelegramIcon } from "./Icons";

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

export function TelegramAckNotification() {
  const pingAck = useTelemetryStore((s) => s.pingAck);
  const pingAckDismissed = useTelemetryStore((s) => s.pingAckDismissed);
  const publicAckNotice = useTelemetryStore((s) => s.publicAckNotice);
  const dismissPingAck = useTelemetryStore((s) => s.dismissPingAck);
  const clearPublicAckNotice = useTelemetryStore((s) => s.clearPublicAckNotice);

  if (pingAck && !pingAckDismissed) {
    const safeAckCtaUrl =
      pingAck.ctaUrl && isSafeHttpsUrl(pingAck.ctaUrl) ? pingAck.ctaUrl : null;

    return (
      <div
        key={`ack-${pingAck.ackedAt}-${pingAck.reply}`}
        role="status"
        aria-label="Live Telegram reply from Matej"
        className="pointer-events-auto os-notif-enter rounded-xl border border-emerald-500/45 bg-[var(--bg-card)]/96 p-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.65)] backdrop-blur-md"
      >
        <div className="flex items-center justify-between gap-2 font-mono text-[9.5px] uppercase tracking-wider">
          <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-emerald-400">
            <TelegramIcon className="h-3 w-3 shrink-0" />
            <span className="truncate">{pingAck.label}</span>
          </span>
          <div className="flex shrink-0 items-center gap-1.5 text-[var(--text-muted)]">
            <span className="tabular-nums">{formatPulaTime(pingAck.ackedAt)} Pula</span>
            <button
              type="button"
              onClick={dismissPingAck}
              aria-label="Dismiss Telegram reply notification"
              className="cursor-pointer rounded px-1 text-xs leading-none text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              ×
            </button>
          </div>
        </div>

        <p className="mt-1 text-[11px] leading-snug text-[var(--text-primary)]">
          {pingAck.reply}
        </p>

        {safeAckCtaUrl ? (
          <div className="mt-2 grid grid-cols-[auto_1fr] gap-2">
            <button
              type="button"
              onClick={dismissPingAck}
              className="min-h-[38px] cursor-pointer rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 font-mono text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:border-white/30"
            >
              Dismiss
            </button>
            <a
              href={safeAckCtaUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => trackEvent("external_link", "ping-ack-book")}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 font-mono text-[11px] font-semibold text-white transition-colors hover:bg-emerald-500"
            >
              <CalendarIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{pingAck.ctaLabel || "Book 15-Min Intro"}</span>
              <ArrowUpRightIcon className="h-3 w-3 shrink-0" />
            </a>
          </div>
        ) : (
          <div className="mt-2">
            <button
              type="button"
              onClick={dismissPingAck}
              className="min-h-[36px] w-full cursor-pointer rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1.5 font-mono text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:border-emerald-500"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>
    );
  }

  if (publicAckNotice) {
    return (
      <div
        key={`pub-${publicAckNotice.ackedAt}-${publicAckNotice.reply}`}
        role="status"
        aria-label="Live desk activity notification"
        className="pointer-events-auto os-notif-enter rounded-xl border border-emerald-500/45 bg-[var(--bg-card)]/96 p-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.65)] backdrop-blur-md"
      >
        <div className="flex items-center justify-between gap-2 font-mono text-[9.5px] uppercase tracking-wider">
          <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-emerald-400">
            <TelegramIcon className="h-3 w-3 shrink-0" />
            <span className="truncate">Live Desk Activity</span>
          </span>
          <div className="flex shrink-0 items-center gap-1.5 text-[var(--text-muted)]">
            <span>now</span>
            <button
              type="button"
              onClick={clearPublicAckNotice}
              aria-label="Dismiss live acknowledgement"
              className="cursor-pointer rounded px-1 text-xs leading-none text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              ×
            </button>
          </div>
        </div>

        <p className="mt-1 text-[10.5px] leading-snug text-[var(--text-secondary)]">
          {publicAckNotice.reply}
        </p>
      </div>
    );
  }

  return null;
}
