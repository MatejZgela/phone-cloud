import { PROFILE } from "../data/profile";
import { trackEvent } from "../lib/analytics";
import { useThemeStore } from "../stores/useThemeStore";
import { DownloadIcon, GitHubIcon, LinkedInIcon, MailIcon, MoonIcon, SunIcon } from "./Icons";

const NAV_LINKS = [
  { href: "#ping", label: "Desk Ping" },
  { href: "#architecture", label: "Architecture" },
  { href: "#projects", label: "Projects" },
  { href: "#experience", label: "Experience" },
] as const;

export function Header() {
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);

  const github = PROFILE.links.find((l) => l.id === "github");
  const linkedin = PROFILE.links.find((l) => l.id === "linkedin");
  const email = PROFILE.links.find((l) => l.id === "email");

  return (
    <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-6">
          <a
            href="#top"
            className="flex items-center gap-2 text-sm font-semibold tracking-tight text-[var(--text-primary)]"
          >
            <span className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] font-mono text-xs">
              MŽ
            </span>
            <span>{PROFILE.name}</span>
          </a>

          <nav aria-label="Primary sections" className="hidden md:flex items-center gap-5">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={PROFILE.cvPath}
            download={PROFILE.cvDownloadName}
            onClick={() => trackEvent("cv_download", "header")}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--text-primary)] px-3 py-1.5 text-xs font-medium text-[var(--bg-canvas)] transition-opacity hover:opacity-90"
          >
            <DownloadIcon className="h-3.5 w-3.5" />
            <span>Download CV</span>
          </a>

          {github ? (
            <a
              href={github.href}
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub profile"
              onClick={() => trackEvent("external_link", "github_header")}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              <GitHubIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">GitHub</span>
            </a>
          ) : null}

          {linkedin ? (
            <a
              href={linkedin.href}
              target="_blank"
              rel="noreferrer"
              aria-label="LinkedIn profile"
              onClick={() => trackEvent("external_link", "linkedin_header")}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              <LinkedInIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">LinkedIn</span>
            </a>
          ) : null}

          {email ? (
            <a
              href={email.href}
              aria-label="Email Matej"
              onClick={() => trackEvent("external_link", "email_header")}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              <MailIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Email</span>
            </a>
          ) : null}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] cursor-pointer"
          >
            {theme === "dark" ? <SunIcon className="h-3.5 w-3.5" /> : <MoonIcon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </header>
  );
}
