import { PROFILE } from "../data/profile";
import { trackEvent } from "../lib/analytics";
import { DownloadIcon, GitHubIcon, LinkedInIcon, MailIcon } from "./Icons";
import { PingDeskCard } from "./PingDeskCard";

export function HeroSection() {
  const email = PROFILE.links.find((l) => l.id === "email");
  const github = PROFILE.links.find((l) => l.id === "github");
  const linkedin = PROFILE.links.find((l) => l.id === "linkedin");

  return (
    <section
      id="top"
      aria-labelledby="hero-heading"
      className="border-b border-[var(--border-hairline)] py-12 sm:py-16"
    >
      <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:items-start lg:gap-12">
        <div className="space-y-6 lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-1 font-mono text-[11px] text-[var(--text-secondary)]">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            <span>{PROFILE.availabilityLabel}</span>
          </div>

          <div className="space-y-3">
            <h1
              id="hero-heading"
              className="text-3xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-4xl"
            >
              {PROFILE.name}
            </h1>
            <p className="text-lg font-medium text-[var(--text-secondary)] sm:text-xl">
              {PROFILE.role}
            </p>
          </div>

          <div className="space-y-3 max-w-2xl text-sm leading-relaxed text-[var(--text-muted)] sm:text-[15px]">
            <p>{PROFILE.summary}</p>
            <p>{PROFILE.secondarySummary}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <a
              href={PROFILE.cvPath}
              download={PROFILE.cvDownloadName}
              onClick={() => trackEvent("cv_download", "hero")}
              className="inline-flex items-center gap-2 rounded-md bg-[var(--text-primary)] px-4 py-2 text-xs font-medium text-[var(--bg-canvas)] transition-opacity hover:opacity-90"
            >
              <DownloadIcon className="h-3.5 w-3.5" />
              <span>Download CV (PDF)</span>
            </a>

            {email ? (
              <a
                href={email.href}
                onClick={() => trackEvent("external_link", "email_hero")}
                className="inline-flex items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-inset)]"
              >
                <MailIcon className="h-3.5 w-3.5" />
                <span>{email.displayValue}</span>
              </a>
            ) : null}

            {github ? (
              <a
                href={github.href}
                target="_blank"
                rel="noreferrer"
                onClick={() => trackEvent("external_link", "github_hero")}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
              >
                <GitHubIcon className="h-3.5 w-3.5" />
                <span>GitHub</span>
              </a>
            ) : null}

            {linkedin ? (
              <a
                href={linkedin.href}
                target="_blank"
                rel="noreferrer"
                onClick={() => trackEvent("external_link", "linkedin_hero")}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
              >
                <LinkedInIcon className="h-3.5 w-3.5" />
                <span>LinkedIn</span>
              </a>
            ) : null}
          </div>

          <dl className="grid grid-cols-2 gap-3 border-t border-[var(--border-hairline)] pt-6 sm:grid-cols-4">
            {PROFILE.highlights.map((item) => (
              <div key={item.label} className="space-y-1">
                <dt className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  {item.label}
                </dt>
                <dd className="text-xs font-medium text-[var(--text-primary)]">{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="lg:col-span-5">
          <PingDeskCard />
        </div>
      </div>
    </section>
  );
}
