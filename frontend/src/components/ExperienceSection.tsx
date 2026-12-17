import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EXPERIENCE, PROFILE, SCROLL_CHAPTERS } from "../data/profile";
import { trackEvent } from "../lib/analytics";
import {
  clamp,
  getSteppedIndex,
  getStepTargetProgress,
} from "../lib/scrollytelling";
import { getChromeHeightPx, useViewportModeSync } from "../lib/useViewportMode";
import { useStageStore } from "../stores/useStageStore";
import { DownloadIcon, GitHubIcon, LinkedInIcon, MailIcon } from "./Icons";

export function ExperienceSection() {
  const { isPinnedMode } = useViewportModeSync();
  const [activeExpIdx, setActiveExpIdx] = useState(0);

  const trackRef = useRef<HTMLElement>(null);
  const spineRef = useRef<HTMLDivElement>(null);

  const setActiveChapter = useStageStore((s) => s.setActiveChapter);
  const registerChapterJump = useStageStore((s) => s.registerChapterJump);
  const scrollToChapter = useStageStore((s) => s.scrollToChapter);

  const scrollToMilestone = useCallback((idx = 0) => {
    const track = trackRef.current;
    if (!track || typeof window === "undefined") return;

    const chromeHeight = getChromeHeightPx();
    const rect = track.getBoundingClientRect();
    const trackTopDoc = rect.top + window.scrollY;
    const viewportHeight = Math.max(window.innerHeight - chromeHeight, 580);
    const totalScrollable = Math.max(1, track.offsetHeight - viewportHeight);
    const targetProgress =
      idx === 0 ? 0.02 : getStepTargetProgress(idx, EXPERIENCE.length);
    const targetY = trackTopDoc - chromeHeight + targetProgress * totalScrollable;

    window.scrollTo({
      top: Math.max(0, Math.round(targetY)),
      behavior: "smooth",
    });
  }, []);

  useEffect(() => {
    if (!isPinnedMode) return;

    registerChapterJump(5, () => scrollToMilestone(0));

    const updateFromScroll = () => {
      const track = trackRef.current;
      if (!track) return;

      const chromeHeight = getChromeHeightPx();
      const rect = track.getBoundingClientRect();
      const viewportHeight = Math.max(window.innerHeight - chromeHeight, 580);
      if (track.offsetHeight <= viewportHeight) return;

      const totalScrollable = track.offsetHeight - viewportHeight;
      const progress = clamp((chromeHeight - rect.top) / totalScrollable, 0, 1);

      if (spineRef.current) {
        spineRef.current.style.height = `${Math.round(progress * 100)}%`;
      }

      const nextIdx = getSteppedIndex(progress, EXPERIENCE.length);
      setActiveExpIdx(nextIdx);

      const midLine = chromeHeight + viewportHeight * 0.45;
      if (rect.top <= midLine && rect.bottom > midLine) {
        setActiveChapter(5);
      }
    };

    let rafId = 0;
    const scheduleUpdate = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateFromScroll();
      });
    };

    updateFromScroll();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });

    return () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      registerChapterJump(5, null);
    };
  }, [isPinnedMode, registerChapterJump, scrollToMilestone, setActiveChapter]);

  const github = useMemo(() => PROFILE.links.find((l) => l.id === "github"), []);
  const linkedin = useMemo(() => PROFILE.links.find((l) => l.id === "linkedin"), []);
  const email = useMemo(() => PROFILE.links.find((l) => l.id === "email"), []);
  const chapter6 = SCROLL_CHAPTERS[5];

  if (!isPinnedMode) {
    return (
      <section
        id="experience"
        aria-labelledby="experience-heading"
        className="scroll-mt-[calc(var(--chrome-height,88px)+16px)] border-b border-[var(--border-hairline)] bg-blueprint-grid py-12 sm:py-16"
      >
        <div className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6">
          <div className="space-y-2 max-w-2xl">
            <p className="font-mono text-xs uppercase tracking-wider text-emerald-500">
              {chapter6?.eyebrow}
            </p>
            <h2
              id="experience-heading"
              className="font-display text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl"
            >
              {chapter6?.heading}
            </h2>
            <p className="text-sm leading-relaxed text-[var(--text-muted)]">
              {chapter6?.description}
            </p>
          </div>

          <div className="divide-y divide-[var(--border-hairline)] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)]">
            {EXPERIENCE.map((item) => (
              <article key={item.id} className="grid gap-4 p-5 sm:grid-cols-12 sm:p-6">
                <div className="space-y-1 sm:col-span-4">
                  <p className="font-mono text-[11px] text-emerald-500">{item.period}</p>
                  <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                    {item.organization}
                  </h3>
                  <p className="text-xs font-medium text-[var(--text-secondary)]">{item.role}</p>
                  <p className="font-mono text-[10px] text-[var(--text-muted)]">{item.location}</p>
                </div>

                <div className="space-y-3 sm:col-span-8">
                  <dl className="grid grid-cols-3 gap-2 font-mono tabular-nums">
                    {item.metrics.map((metric) => (
                      <div
                        key={metric.label}
                        className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1.5"
                      >
                        <dt className="truncate text-[9px] uppercase text-[var(--text-muted)]">
                          {metric.label}
                        </dt>
                        <dd className="text-xs font-semibold text-[var(--text-primary)]">
                          {metric.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {item.summary}
                  </p>
                  <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                    {item.outcomes.map((outcome) => (
                      <li key={outcome} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-500" />
                        <span>{outcome}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>

          <div className="flex flex-col gap-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-emerald-500">
                Ready to Collaborate
              </p>
              <p className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                {PROFILE.availabilityLabel}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={PROFILE.cvPath}
                download={PROFILE.cvDownloadName}
                onClick={() => trackEvent("cv_download", "experience")}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-[var(--text-primary)] px-3.5 py-2 text-xs font-medium text-[var(--bg-canvas)]"
              >
                <DownloadIcon className="h-3.5 w-3.5" />
                <span>Download CV</span>
              </a>
              <a
                href="#ping"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[var(--accent-amber)]/60 bg-[var(--accent-amber-soft)] px-4 py-2 font-mono text-xs font-medium text-[var(--accent-amber)]"
              >
                <span>Ping Matej&apos;s Desk -&gt;</span>
              </a>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const activeItem = EXPERIENCE[activeExpIdx] ?? EXPERIENCE[0];
  if (!activeItem) return null;

  return (
    <section
      id="experience"
      ref={trackRef}
      aria-labelledby="experience-heading"
      className="relative h-[340vh] scroll-mt-[var(--chrome-height,88px)] border-b border-[var(--border-hairline)]"
    >
      <div className="sticky top-[var(--chrome-height,88px)] h-[calc(100svh-var(--chrome-height,88px))] min-h-[580px] overflow-hidden bg-blueprint-grid">
        <div className="mx-auto grid h-full max-w-6xl grid-cols-12 items-center gap-8 px-4 py-6 sm:px-6 lg:pr-24">
          {/* Left: Vertical Career Spine (padded clear of bottom-left chapter counter) */}
          <div className="col-span-5 space-y-5 pb-12">
            <div className="space-y-2">
              <p className="font-mono text-xs uppercase tracking-wider text-emerald-500">
                {chapter6?.eyebrow}
              </p>
              <h2
                id="experience-heading"
                className="font-display text-3xl font-bold tracking-tight text-[var(--text-primary)] xl:text-4xl"
              >
                {chapter6?.heading}
              </h2>
              <p className="text-xs leading-relaxed text-[var(--text-muted)] xl:text-sm">
                {chapter6?.description}
              </p>
            </div>

            <div className="relative pl-6">
              {/* Hairline track + emerald fill */}
              <div
                aria-hidden="true"
                className="absolute top-2 bottom-2 left-2 w-[2px] bg-[var(--border-hairline)]"
              >
                <div
                  ref={spineRef}
                  className="w-full bg-emerald-500 transition-[height] duration-150"
                  style={{ height: "0%" }}
                />
              </div>

              <ol className="space-y-3">
                {EXPERIENCE.map((item, idx) => {
                  const isCurrent = idx === activeExpIdx;
                  const isPassed = idx <= activeExpIdx;
                  return (
                    <li key={item.id} className="relative">
                      <span
                        aria-hidden="true"
                        className={`absolute -left-[21px] top-3 h-2.5 w-2.5 rounded-full border transition-colors ${
                          isCurrent
                            ? "border-emerald-400 bg-emerald-500"
                            : isPassed
                              ? "border-emerald-500/60 bg-[var(--bg-canvas)]"
                              : "border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
                        }`}
                      />

                      <button
                        type="button"
                        onClick={() => scrollToMilestone(idx)}
                        aria-current={isCurrent ? "step" : undefined}
                        className={`w-full rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                          isCurrent
                            ? "border-emerald-500/60 bg-[var(--bg-card)]"
                            : "border-[var(--border-hairline)] bg-[var(--bg-card)]/60 hover:bg-[var(--bg-card)]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                          <span className={isCurrent ? "text-emerald-500" : "text-[var(--text-muted)]"}>
                            {item.period}
                          </span>
                          <span className="text-[var(--text-muted)]">
                            {String(idx + 1).padStart(2, "0")} / 04
                          </span>
                        </div>
                        <p className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                          {item.organization}
                        </p>
                        <p className="truncate text-xs text-[var(--text-muted)]">{item.role}</p>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>

          {/* Right: Active Milestone Spotlight + Hiring Finale */}
          <div className="col-span-7 flex max-h-full flex-col justify-center space-y-4">
            <article
              key={activeItem.id}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-emerald-500">
                    {activeItem.period} · {activeItem.location}
                  </p>
                  <h3 className="font-display mt-1 text-2xl font-bold tracking-tight text-[var(--text-primary)] xl:text-3xl">
                    {activeItem.organization}
                  </h3>
                  <p className="mt-0.5 text-sm font-medium text-[var(--text-secondary)]">
                    {activeItem.role}
                  </p>
                </div>

                <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                  MILESTONE 0{activeExpIdx + 1}
                </span>
              </div>

              <dl className="grid grid-cols-3 gap-2.5 font-mono tabular-nums">
                {activeItem.metrics.map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2"
                  >
                    <dt className="truncate text-[9px] uppercase tracking-wider text-[var(--text-muted)]">
                      {metric.label}
                    </dt>
                    <dd className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                      {metric.value}
                    </dd>
                  </div>
                ))}
              </dl>

              <p className="text-xs leading-relaxed text-[var(--text-secondary)] xl:text-sm">
                {activeItem.summary}
              </p>

              <ul className="space-y-2 text-xs leading-relaxed text-[var(--text-muted)]">
                {activeItem.outcomes.map((outcome) => (
                  <li key={outcome} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                    <span>{outcome}</span>
                  </li>
                ))}
              </ul>
            </article>

            {/* Hiring Finale Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)]/95 px-5 py-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-emerald-500">
                  {PROFILE.availabilityLabel}
                </p>
                <p className="mt-0.5 text-xs font-medium text-[var(--text-primary)]">
                  Senior Frontend &amp; Full-Stack Roles · Available Immediately
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={PROFILE.cvPath}
                  download={PROFILE.cvDownloadName}
                  onClick={() => trackEvent("cv_download", "experience")}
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
                    aria-label="GitHub"
                    onClick={() => trackEvent("external_link", "github_experience")}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <GitHubIcon className="h-3.5 w-3.5" />
                  </a>
                ) : null}

                {linkedin ? (
                  <a
                    href={linkedin.href}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="LinkedIn"
                    onClick={() => trackEvent("external_link", "linkedin_experience")}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <LinkedInIcon className="h-3.5 w-3.5" />
                  </a>
                ) : null}

                {email ? (
                  <a
                    href={email.href}
                    aria-label="Email"
                    onClick={() => trackEvent("external_link", "email_experience")}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <MailIcon className="h-3.5 w-3.5" />
                  </a>
                ) : null}

                <button
                  type="button"
                  onClick={() => scrollToChapter(3)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-amber)]/60 bg-[var(--accent-amber-soft)] px-3.5 py-1.5 font-mono text-xs font-medium text-[var(--accent-amber)] transition-colors hover:bg-[var(--accent-amber)]/20 cursor-pointer"
                >
                  <span>Ping Matej&apos;s Desk -&gt;</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
