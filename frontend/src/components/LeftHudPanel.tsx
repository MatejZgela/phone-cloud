import {
  BOOKING_URL,
  HIRING_SPECS,
  MAILTO_INTRO_URL,
  PROFILE,
} from "../data/profile";
import { trackEvent } from "../lib/analytics";
import { ROLE_LENSES, getRoleLensMeta } from "../lib/roleLens";
import { useOsStore } from "../stores/useOsStore";
import { useTelemetryStore } from "../stores/useTelemetryStore";
import { HandoffKitMenu } from "./HandoffKitMenu";
import {
  CalendarIcon,
  CameraIcon,
  DownloadIcon,
  GitHubIcon,
  LinkedInIcon,
  MailIcon,
} from "./Icons";

export function LeftHudPanel() {
  const status = useTelemetryStore((s) => s.status);
  const failoverMode = useTelemetryStore((s) => s.failoverMode);
  const activeStreams = useTelemetryStore((s) => s.data?.activeStreams ?? null);
  const maxStreams = useTelemetryStore((s) => s.data?.maxStreams ?? null);
  const openApp = useOsStore((s) => s.openApp);
  const roleLens = useOsStore((s) => s.roleLens);
  const setRoleLens = useOsStore((s) => s.setRoleLens);
  const activeBrief = useOsStore((s) => s.activeBrief);

  const lensMeta = getRoleLensMeta(roleLens);
  const introHref = BOOKING_URL || MAILTO_INTRO_URL;
  const introLabel = BOOKING_URL ? "Book 15-Min Intro" : "Request 15-Min Intro";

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
          {activeBrief ? (
            <span className="truncate rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[9px] text-emerald-300">
              Prepared for: {activeBrief.label}
            </span>
          ) : roleLens !== "all" ? (
            <span className="rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[9px] uppercase text-emerald-300">
              Lens: {lensMeta.shortLabel}
            </span>
          ) : null}
        </div>
        <h1 className="mt-1.5 text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
          {PROFILE.name}
        </h1>
        <p className="mt-1 text-sm font-medium text-[var(--text-secondary)]">
          {lensMeta.roleTitle}
        </p>
        <p className="mt-1 font-mono text-[10px] tracking-wide text-[var(--text-muted)]">
          {lensMeta.highlightTag}
        </p>
      </div>

      {/* Above-the-fold Role Lens Switcher */}
      <div
        role="tablist"
        aria-label="Tailor portfolio by role lens"
        className="mt-3.5 flex flex-wrap gap-1"
      >
        {ROLE_LENSES.map((lens) => {
          const isActive = lens.id === roleLens;
          return (
            <button
              key={lens.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setRoleLens(lens.id)}
              className={`cursor-pointer rounded border px-2 py-0.5 font-mono text-[9.5px] transition-colors ${
                isActive
                  ? "border-emerald-500/60 bg-emerald-500/15 font-semibold text-emerald-300"
                  : "border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-muted)] hover:border-white/25 hover:text-[var(--text-primary)]"
              }`}
            >
              {lens.shortLabel}
            </button>
          );
        })}
      </div>

      {/* 3-Cell Quantified Impact Strip (syncs with active lens) */}
      <div className="mt-2.5 grid grid-cols-3 gap-2">
        {lensMeta.proofMetrics.map((item) => (
          <div
            key={`${roleLens}-${item.label}`}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 py-1.5 text-center font-mono"
          >
            <span className="block text-[12px] font-semibold tabular-nums text-emerald-400">
              {item.value}
            </span>
            <span className="block truncate text-[8.5px] uppercase tracking-wide text-[var(--text-muted)]">
              {item.label}
            </span>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() =>
          openApp("projects", { itemId: lensMeta.featuredProjectId })
        }
        className="mt-2 flex w-full cursor-pointer items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/[0.06] px-2.5 py-1.5 font-mono text-[10px] font-medium text-emerald-300 transition-colors hover:border-emerald-400/60 hover:bg-emerald-500/12"
      >
        <span className="truncate">{lensMeta.featuredCtaLabel}</span>
        <span aria-hidden="true">→</span>
      </button>

      {/* 5-Second Recruiter Logistics 2x2 Grid */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        {HIRING_SPECS.map((spec) => (
          <div
            key={spec.label}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)]/70 px-2.5 py-1.5"
          >
            <span className="block font-mono text-[9px] uppercase tracking-wider text-[var(--text-muted)]">
              {spec.label}
            </span>
            <span
              title={spec.value}
              className="mt-0.5 block truncate text-[10.5px] font-semibold text-[var(--text-primary)]"
            >
              {spec.value}
            </span>
          </div>
        ))}
      </div>

      {/* Primary Fast-Track CTAs */}
      <div className="mt-4 flex flex-wrap gap-2">
        <a
          href={introHref}
          target={BOOKING_URL ? "_blank" : undefined}
          rel={BOOKING_URL ? "noreferrer" : undefined}
          onClick={() => trackEvent("external_link", "left-hud-book")}
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/60 bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-500"
        >
          <CalendarIcon className="h-3.5 w-3.5" />
          <span>{introLabel}</span>
        </a>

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
          <span>Ping My Desk</span>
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
      <div className="mt-3 flex items-center gap-2">
        <HandoffKitMenu />
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3.5 font-mono text-[10px] tracking-wide">
        <span
          title="Live viewers connected · Android 17 phone · Charging capped at 80% to protect battery longevity"
          className="min-w-0 truncate text-[var(--text-muted)] tabular-nums"
        >
          {activeStreams !== null && maxStreams !== null
            ? `${activeStreams}/${maxStreams} LIVE • ANDROID 17 • 80% BATTERY CAP`
            : "NODE 22 • ANDROID 17 • 80% BATTERY CAP"}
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
