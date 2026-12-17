import type { MouseEvent } from "react";
import { PROFILE, SCROLL_CHAPTERS } from "../data/profile";
import { trackEvent } from "../lib/analytics";
import type { ChapterIndex } from "../lib/scrollytelling";
import { useStageStore } from "../stores/useStageStore";
import { useTelemetryStore } from "../stores/useTelemetryStore";
import { useThemeStore } from "../stores/useThemeStore";
import { DownloadIcon, GitHubIcon, LinkedInIcon, MailIcon, MoonIcon, SunIcon } from "./Icons";

export function Header() {
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const isPinnedMode = useStageStore((s) => s.isPinnedMode);
  const activeChapter = useStageStore((s) => s.activeChapter);
  const scrollToChapter = useStageStore((s) => s.scrollToChapter);
  const telemetryStatus = useTelemetryStore((s) => s.status);

  const github = PROFILE.links.find((l) => l.id === "github");
  const linkedin = PROFILE.links.find((l) => l.id === "linkedin");
  const email = PROFILE.links.find((l) => l.id === "email");

  function handleChapterNav(event: MouseEvent<HTMLAnchorElement>, chapter: ChapterIndex) {
    if (!isPinnedMode) return;
    event.preventDefault();
    scrollToChapter(chapter);
  }

  const sublineText =
    telemetryStatus === "live"
      ? "LIVE SSE TELEMETRY // TERMUX NODE v22"
      : telemetryStatus === "offline"
        ? "SSE OFFLINE // RETRY ON NETWORK"
        : "SSE RECONNECTING // TERMUX NODE v22";

  return (
    <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/95 backdrop-blur-sm transition-colors duration-300">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <div className="flex min-w-0 items-center gap-4 xl:gap-6">
          <a
            href="#top"
            onClick={(e) => handleChapterNav(e, 0)}
            className="flex shrink-0 flex-col"
          >
            <span className="whitespace-nowrap font-mono text-xs font-semibold tracking-wider text-[var(--text-primary)]">
              MATEJ ŽGELA{" "}
              <span className="hidden sm:inline font-normal text-[var(--text-muted)]">
                // PULA, CROATIA
              </span>
            </span>
            <span className="hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-[9.5px] tracking-wider text-[var(--text-muted)]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  telemetryStatus === "live"
                    ? "bg-emerald-500"
                    : telemetryStatus === "offline"
                      ? "bg-rose-500"
                      : "bg-amber-500"
                }`}
              />
              <span>{sublineText}</span>
            </span>
          </a>

          <nav aria-label="Primary sections" className="hidden lg:flex items-center gap-3 xl:gap-4">
            {SCROLL_CHAPTERS.slice(1).map((chapter, idx) => {
              const ch = (idx + 1) as ChapterIndex;
              const isCurrent = isPinnedMode && activeChapter === ch;
              return (
                <a
                  key={chapter.id}
                  href={`#${chapter.id}`}
                  onClick={(e) => handleChapterNav(e, ch)}
                  className={`whitespace-nowrap font-mono text-[10.5px] xl:text-[11px] transition-colors ${
                    isCurrent
                      ? "font-semibold text-emerald-500"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {chapter.code} {chapter.label}
                </a>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <a
            href={PROFILE.cvPath}
            download={PROFILE.cvDownloadName}
            onClick={() => trackEvent("cv_download", "header")}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-inset)]"
          >
            <DownloadIcon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Download CV</span>
          </a>

          {github ? (
            <a
              href={github.href}
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub profile"
              onClick={() => trackEvent("external_link", "github_header")}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              <GitHubIcon className="h-3.5 w-3.5" />
            </a>
          ) : null}

          {linkedin ? (
            <a
              href={linkedin.href}
              target="_blank"
              rel="noreferrer"
              aria-label="LinkedIn profile"
              onClick={() => trackEvent("external_link", "linkedin_header")}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              <LinkedInIcon className="h-3.5 w-3.5" />
            </a>
          ) : null}

          {email ? (
            <a
              href={email.href}
              aria-label="Email Matej"
              onClick={() => trackEvent("external_link", "email_header")}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              <MailIcon className="h-3.5 w-3.5" />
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

          <a
            href="#ping"
            onClick={(e) => handleChapterNav(e, 3)}
            className="hidden sm:inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[var(--accent-amber)]/60 bg-[var(--accent-amber-soft)] px-3 py-1 font-mono text-[11px] font-medium text-[var(--accent-amber)] transition-colors hover:bg-[var(--accent-amber)]/20"
          >
            <span>Ping Matej&apos;s Desk</span>
            <span aria-hidden="true">-&gt;</span>
          </a>
        </div>
      </div>
    </header>
  );
}
