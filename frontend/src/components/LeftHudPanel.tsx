import { useState } from "react";
import {
  BOOKING_URL,
  HIRING_SPECS,
  PROFILE,
  buildSlackBrief,
} from "../data/profile";
import { trackEvent } from "../lib/analytics";
import { getRoleLensMeta } from "../lib/roleLens";
import { useOsStore } from "../stores/useOsStore";
import { useTelemetryStore } from "../stores/useTelemetryStore";
import {
  CalendarIcon,
  CameraIcon,
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  GitHubIcon,
  LinkedInIcon,
  MailIcon,
  PrinterIcon,
} from "./Icons";

export function LeftHudPanel() {
  const [copiedBrief, setCopiedBrief] = useState(false);

  const status = useTelemetryStore((s) => s.status);
  const failoverMode = useTelemetryStore((s) => s.failoverMode);
  const activeStreams = useTelemetryStore((s) => s.data?.activeStreams ?? null);
  const maxStreams = useTelemetryStore((s) => s.data?.maxStreams ?? null);
  const openApp = useOsStore((s) => s.openApp);
  const roleLens = useOsStore((s) => s.roleLens);

  const lensMeta = getRoleLensMeta(roleLens);

  const badgeLabel = failoverMode
    ? "FAILOVER"
    : status === "live"
      ? "SYSTEM OK"
      : status === "snapshot"
        ? "SNAPSHOT"
        : status === "offline"
          ? "OFFLINE"
          : "SYNCING";

  const badgeClass = failoverMode
    ? "border-amber-500/35 bg-amber-500/10 text-amber-400"
    : status === "live"
      ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-400"
      : status === "snapshot"
        ? "border-amber-500/35 bg-amber-500/10 text-amber-300"
        : status === "offline"
          ? "border-rose-500/35 bg-rose-500/10 text-rose-400"
          : "border-amber-500/35 bg-amber-500/10 text-amber-400";

  async function handleCopyBrief() {
    try {
      await navigator.clipboard.writeText(buildSlackBrief());
      setCopiedBrief(true);
      setTimeout(() => setCopiedBrief(false), 2000);
    } catch {
      // Clipboard blocked in restricted context
    }
  }

  return (
    <aside
      aria-label="Engineer credentials and quick actions"
      className="hidden lg:flex w-full max-w-[460px] flex-col rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)]/95 p-6 shadow-xl"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-emerald-400">
            Bare-Metal Phone Cloud • Pula, HR
          </p>
          {roleLens !== "all" ? (
            <span className="rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[9px] uppercase text-emerald-300">
              Lens: {lensMeta.shortLabel}
            </span>
          ) : null}
        </div>
        <h1 className="mt-1.5 text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
          {PROFILE.name}
        </h1>
        <p className="mt-1 text-sm font-medium text-[var(--text-secondary)]">
          {PROFILE.role}
        </p>
        <p className="mt-1 font-mono text-[10px] tracking-wide text-[var(--text-muted)]">
          {roleLens !== "all" ? lensMeta.highlightTag : PROFILE.primaryStack}
        </p>
      </div>

      {/* 5-Second Recruiter Logistics 2x2 Grid */}
      <div className="mt-4 grid grid-cols-2 gap-2">
        {HIRING_SPECS.map((spec) => (
          <div
            key={spec.label}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1.5"
          >
            <span className="block font-mono text-[9px] uppercase tracking-wider text-[var(--text-muted)]">
              {spec.label}
            </span>
            <span
              title={spec.value}
              className="mt-0.5 block truncate text-[11px] font-semibold text-[var(--text-primary)]"
            >
              {spec.value}
            </span>
          </div>
        ))}
      </div>

      <p className="mt-3.5 text-xs leading-relaxed text-[var(--text-muted)]">
        {PROFILE.summary}
      </p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        {PROFILE.highlights.slice(0, 2).map((item) => (
          <div
            key={item.label}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)]/70 px-2.5 py-1.5"
          >
            <span
              title={item.label}
              className="block truncate font-mono text-[9px] text-[var(--text-muted)]"
            >
              {item.label}
            </span>
            <span
              title={item.value}
              className="mt-0.5 block truncate text-[11px] font-semibold text-[var(--text-primary)]"
            >
              {item.value}
            </span>
          </div>
        ))}
      </div>

      {/* Primary Fast-Track CTAs */}
      <div className="mt-4 flex flex-wrap gap-2">
        {BOOKING_URL ? (
          <a
            href={BOOKING_URL}
            target="_blank"
            rel="noreferrer"
            onClick={() => trackEvent("external_link", "left-hud-book")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/60 bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-500"
          >
            <CalendarIcon className="h-3.5 w-3.5" />
            <span>Book 15-Min Intro</span>
          </a>
        ) : null}

        <a
          href={PROFILE.cvPath}
          download={PROFILE.cvDownloadName}
          onClick={() => trackEvent("cv_download", "left-hud")}
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300 transition-colors hover:border-emerald-400 hover:bg-emerald-500/20"
        >
          <DownloadIcon className="h-3.5 w-3.5" />
          <span>Download CV</span>
        </a>

        <button
          type="button"
          onClick={() => openApp("actuator")}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-500/45 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-300 transition-colors hover:border-amber-400 hover:bg-amber-500/20"
        >
          <CameraIcon className="h-3.5 w-3.5" />
          <span>Ping Desk</span>
        </button>

        {PROFILE.links.map((link) => {
          const Icon =
            link.id === "github"
              ? GitHubIcon
              : link.id === "linkedin"
                ? LinkedInIcon
                : MailIcon;
          return (
            <a
              key={link.id}
              href={link.href}
              target={link.external ? "_blank" : undefined}
              rel={link.external ? "noreferrer" : undefined}
              onClick={() => trackEvent("external_link", `left-hud-${link.id}`)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-white/25 hover:text-[var(--text-primary)]"
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{link.label}</span>
            </a>
          );
        })}
      </div>

      {/* Shareable Hiring-Manager Packet Utilities */}
      <div className="mt-3 flex items-center gap-2 font-mono text-[10px]">
        <button
          type="button"
          onClick={() => void handleCopyBrief()}
          className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)]/70 px-2 py-1 text-[var(--text-muted)] transition-colors hover:border-white/25 hover:text-[var(--text-primary)]"
        >
          {copiedBrief ? (
            <CheckIcon className="h-3 w-3 text-emerald-400" />
          ) : (
            <CopyIcon className="h-3 w-3" />
          )}
          <span>{copiedBrief ? "Brief Copied" : "Copy Slack Brief"}</span>
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)]/70 px-2 py-1 text-[var(--text-muted)] transition-colors hover:border-white/25 hover:text-[var(--text-primary)]"
        >
          <PrinterIcon className="h-3 w-3" />
          <span>Print Brief</span>
        </button>
      </div>

      <div className="mt-5 flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3.5 font-mono text-[10px] tracking-wide">
        <span
          title="NODE 22 • ANDROID 17 CUSTOM ROM • 80% CAP"
          className="min-w-0 truncate text-[var(--text-muted)] tabular-nums"
        >
          {activeStreams !== null && maxStreams !== null
            ? `SSE ${activeStreams}/${maxStreams} • ANDROID 17 • 80% CAP`
            : "NODE 22 • ANDROID 17 CUSTOM ROM • 80% CAP"}
        </span>
        <div className="flex shrink-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => openApp("privacy")}
            className="shrink-0 whitespace-nowrap cursor-pointer text-[var(--text-muted)] underline decoration-[var(--border-hairline)] underline-offset-2 hover:text-[var(--text-primary)]"
          >
            Privacy
          </button>
          <span
            className={`shrink-0 whitespace-nowrap rounded border px-2 py-0.5 font-semibold ${badgeClass}`}
          >
            {badgeLabel}
          </span>
        </div>
      </div>
    </aside>
  );
}
