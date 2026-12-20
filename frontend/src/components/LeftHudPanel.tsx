import { PROFILE } from "../data/profile";
import { trackEvent } from "../lib/analytics";
import { useOsStore } from "../stores/useOsStore";
import { useTelemetryStore } from "../stores/useTelemetryStore";
import { DownloadIcon, GitHubIcon, LinkedInIcon, MailIcon } from "./Icons";

export function LeftHudPanel() {
  const status = useTelemetryStore((s) => s.status);
  const failoverMode = useTelemetryStore((s) => s.failoverMode);
  const openApp = useOsStore((s) => s.openApp);

  const badgeLabel = failoverMode
    ? "FAILOVER"
    : status === "live"
      ? "SYSTEM OK"
      : status === "offline"
        ? "OFFLINE"
        : "SYNCING";

  const badgeClass = failoverMode
    ? "border-amber-500/35 bg-amber-500/10 text-amber-400"
    : status === "live"
      ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-400"
      : status === "offline"
        ? "border-rose-500/35 bg-rose-500/10 text-rose-400"
        : "border-amber-500/35 bg-amber-500/10 text-amber-400";

  return (
    <aside
      aria-label="Engineer credentials and quick actions"
      className="hidden lg:flex w-full max-w-[460px] flex-col rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)]/95 p-7 shadow-xl"
    >
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-emerald-400">
          Bare-Metal Phone Cloud • Pula, HR
        </p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
          {PROFILE.name}
        </h2>
        <p className="mt-1 text-sm font-medium text-[var(--text-secondary)]">
          {PROFILE.role}
        </p>
        <p className="mt-1 font-mono text-[10px] tracking-wide text-[var(--text-muted)]">
          {PROFILE.primaryStack}
        </p>
        <p className="mt-2 font-mono text-[10.5px] leading-snug text-emerald-400/90">
          {PROFILE.availabilityLabel}
        </p>
      </div>

      <p className="mt-4 text-xs leading-relaxed text-[var(--text-muted)]">
        {PROFILE.summary}
      </p>
      <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
        {PROFILE.secondarySummary}
      </p>

      <div className="mt-5 grid grid-cols-2 gap-2.5">
        {PROFILE.highlights.map((item) => (
          <div
            key={item.label}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2"
          >
            <span
              title={item.label}
              className="block truncate font-mono text-[9.5px] text-[var(--text-muted)]"
            >
              {item.label}
            </span>
            <span
              title={item.value}
              className="mt-0.5 block truncate text-xs font-semibold text-[var(--text-primary)]"
            >
              {item.value}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <a
          href={PROFILE.cvPath}
          download={PROFILE.cvDownloadName}
          onClick={() => trackEvent("cv_download", "left-hud")}
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300 transition-colors hover:border-emerald-400 hover:bg-emerald-500/20"
        >
          <DownloadIcon className="h-3.5 w-3.5" />
          <span>Download CV</span>
        </a>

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
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-white/25 hover:text-[var(--text-primary)]"
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{link.label}</span>
            </a>
          );
        })}
      </div>

      <div className="mt-6 flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-4 font-mono text-[10px] tracking-wide">
        <span
          title="NODE 22 • ANDROID 17 CUSTOM ROM • 80% CAP"
          className="min-w-0 truncate text-[var(--text-muted)]"
        >
          NODE 22 • ANDROID 17 CUSTOM ROM • 80% CAP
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
