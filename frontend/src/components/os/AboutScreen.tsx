import {
  ABOUT_PROFILE,
  BOOKING_URL,
  HIRING_SPECS,
  PROFILE,
} from "../../data/profile";
import { trackEvent } from "../../lib/analytics";
import { useOsStore } from "../../stores/useOsStore";
import { HandoffKitMenu } from "../HandoffKitMenu";
import {
  BriefcaseIcon,
  CalendarIcon,
  DownloadIcon,
  FolderStackIcon,
  GitHubIcon,
  LinkedInIcon,
  MailIcon,
} from "../Icons";

export function AboutScreen() {
  const openApp = useOsStore((s) => s.openApp);

  return (
    <div className="os-scroll-hidden h-full w-full space-y-2.5 px-3 py-2.5">
      {/* Identity & Full Intro */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
            {PROFILE.name}
          </h2>
          <span className="shrink-0 font-mono text-[9.5px] uppercase tracking-wider text-emerald-400">
            Pula, HR
          </span>
        </div>
        <p className="mt-0.5 text-xs font-medium text-[var(--text-secondary)]">
          {PROFILE.role}
        </p>
        <p className="mt-0.5 font-mono text-[9px] text-[var(--text-muted)]">
          {PROFILE.primaryStack}
        </p>
        <p className="mt-0.5 font-mono text-[9.5px] text-emerald-400/90">
          {ABOUT_PROFILE.languages}
        </p>

        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          {HIRING_SPECS.map((spec) => (
            <div
              key={spec.label}
              className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 py-1"
            >
              <span className="block font-mono text-[8.5px] uppercase text-[var(--text-muted)]">
                {spec.label}
              </span>
              <span className="block truncate text-[10px] font-semibold text-[var(--text-primary)]">
                {spec.value}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-2.5 space-y-2 border-t border-[var(--border-hairline)] pt-2.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
          {ABOUT_PROFILE.introParagraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
      </section>

      {/* Core Technical Domains (No skill bars/meters) */}
      <section
        aria-label="Core technical domains"
        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3"
      >
        <p className="mb-2 font-mono text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
          Core Engineering Stack
        </p>
        <div className="space-y-2">
          {ABOUT_PROFILE.focusGroups.map((group) => (
            <div key={group.label}>
              <p className="mb-1 font-mono text-[9px] uppercase tracking-wider text-emerald-400/90">
                {group.label}
              </p>
              <div className="flex flex-wrap gap-1">
                {group.items.map((item) => (
                  <span
                    key={item}
                    className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--text-secondary)]"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Quick Contact & Shortcuts */}
      <section
        aria-label="Quick contact and navigation"
        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
            Direct Links
          </p>
          <HandoffKitMenu compact align="right" />
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {BOOKING_URL ? (
            <a
              href={BOOKING_URL}
              target="_blank"
              rel="noreferrer"
              onClick={() => trackEvent("external_link", "about-screen-book")}
              className="col-span-2 flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-emerald-400/60 bg-emerald-600 px-2.5 py-2 font-mono text-[10.5px] font-semibold text-white transition-colors hover:bg-emerald-500"
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              <span>Book 15-Min Intro</span>
            </a>
          ) : null}

          <a
            href={PROFILE.cvPath}
            download={PROFILE.cvDownloadName}
            onClick={() => trackEvent("cv_download", "about-screen")}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-2 font-mono text-[10.5px] font-semibold text-emerald-300 transition-colors hover:border-emerald-400"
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
                onClick={() => trackEvent("external_link", `about-screen-${link.id}`)}
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-2 font-mono text-[10.5px] text-[var(--text-secondary)] transition-colors hover:border-white/25 hover:text-[var(--text-primary)]"
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{link.label}</span>
              </a>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-1.5 border-t border-[var(--border-hairline)] pt-2">
          <button
            type="button"
            onClick={() => openApp("projects")}
            className="flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1.5 font-mono text-[10px] text-[var(--text-secondary)] transition-colors hover:border-white/25 hover:text-[var(--text-primary)]"
          >
            <FolderStackIcon className="h-3.5 w-3.5" />
            <span>Case Studies →</span>
          </button>
          <button
            type="button"
            onClick={() => openApp("experience")}
            className="flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1.5 font-mono text-[10px] text-[var(--text-secondary)] transition-colors hover:border-white/25 hover:text-[var(--text-primary)]"
          >
            <BriefcaseIcon className="h-3.5 w-3.5" />
            <span>Experience →</span>
          </button>
        </div>
      </section>
    </div>
  );
}
