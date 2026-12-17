import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SCROLL_CHAPTERS } from "../data/profile";
import { PROJECTS } from "../data/projects";
import { trackEvent } from "../lib/analytics";
import {
  clamp,
  getSteppedIndex,
  getStepTargetProgress,
} from "../lib/scrollytelling";
import { getChromeHeightPx, useViewportModeSync } from "../lib/useViewportMode";
import { useStageStore } from "../stores/useStageStore";
import { ArrowUpRightIcon } from "./Icons";
import { ProjectBlueprintVisual } from "./ProjectBlueprintVisual";

export function ProjectsSection() {
  const { isPinnedMode } = useViewportModeSync();
  const [showAllMobile, setShowAllMobile] = useState(false);
  const [scrollFeaturedIdx, setScrollFeaturedIdx] = useState(0);
  const [manualArchiveId, setManualArchiveId] = useState<string | null>(null);
  const [deckProgress, setDeckProgress] = useState(0);

  const trackRef = useRef<HTMLElement>(null);
  const setActiveChapter = useStageStore((s) => s.setActiveChapter);
  const registerChapterJump = useStageStore((s) => s.registerChapterJump);

  const featuredProjects = useMemo(
    () => PROJECTS.filter((p) => p.featured !== false),
    [],
  );
  const additionalProjects = useMemo(
    () => PROJECTS.filter((p) => p.featured === false),
    [],
  );

  const scrollToProjects = useCallback((featuredIndex = 0) => {
    const track = trackRef.current;
    if (!track || typeof window === "undefined") return;

    const chromeHeight = getChromeHeightPx();
    const rect = track.getBoundingClientRect();
    const trackTopDoc = rect.top + window.scrollY;
    const viewportHeight = Math.max(window.innerHeight - chromeHeight, 580);
    const totalScrollable = Math.max(1, track.offsetHeight - viewportHeight);
    const targetProgress =
      featuredIndex === 0
        ? 0.02
        : getStepTargetProgress(featuredIndex, featuredProjects.length);
    const targetY = trackTopDoc - chromeHeight + targetProgress * totalScrollable;

    window.scrollTo({
      top: Math.max(0, Math.round(targetY)),
      behavior: "smooth",
    });
  }, [featuredProjects.length]);

  useEffect(() => {
    if (!isPinnedMode) return;

    registerChapterJump(4, () => {
      setManualArchiveId(null);
      scrollToProjects(0);
    });

    const updateFromScroll = () => {
      const track = trackRef.current;
      if (!track) return;

      const chromeHeight = getChromeHeightPx();
      const rect = track.getBoundingClientRect();
      const viewportHeight = Math.max(window.innerHeight - chromeHeight, 580);
      if (track.offsetHeight <= viewportHeight) return;

      const totalScrollable = track.offsetHeight - viewportHeight;
      const progress = clamp((chromeHeight - rect.top) / totalScrollable, 0, 1);

      const nextIdx = getSteppedIndex(progress, featuredProjects.length);
      setScrollFeaturedIdx((prev) => {
        if (prev !== nextIdx) {
          setManualArchiveId(null);
        }
        return nextIdx;
      });
      setDeckProgress(progress);

      const midLine = chromeHeight + viewportHeight * 0.45;
      if (rect.top <= midLine && rect.bottom > midLine) {
        setActiveChapter(4);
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
      registerChapterJump(4, null);
    };
  }, [
    featuredProjects.length,
    isPinnedMode,
    registerChapterJump,
    scrollToProjects,
    setActiveChapter,
  ]);

  const chapter5 = SCROLL_CHAPTERS[4];

  if (!isPinnedMode) {
    const visibleProjects = showAllMobile ? PROJECTS : featuredProjects;
    return (
      <section
        id="projects"
        aria-labelledby="projects-heading"
        className="scroll-mt-[calc(var(--chrome-height,88px)+16px)] border-b border-[var(--border-hairline)] bg-blueprint-grid py-12 sm:py-16"
      >
        <div className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6">
          <div className="space-y-2 max-w-2xl">
            <p className="font-mono text-xs uppercase tracking-wider text-emerald-500">
              {chapter5?.eyebrow}
            </p>
            <h2
              id="projects-heading"
              className="font-display text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl"
            >
              {chapter5?.heading}
            </h2>
            <p className="text-sm leading-relaxed text-[var(--text-muted)]">
              {chapter5?.description}
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {visibleProjects.map((project, index) => (
              <article
                key={project.id}
                onClick={() => trackEvent("project_click", project.id)}
                className="flex min-w-0 flex-col justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 sm:p-6 space-y-5"
              >
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[11px] text-[var(--text-muted)]">
                        {String(index + 1).padStart(2, "0")} // {project.category}
                      </p>
                      <h3 className="font-display mt-1 text-xl font-bold tracking-tight text-[var(--text-primary)]">
                        {project.name}
                      </h3>
                    </div>

                    {project.isThisServer ? (
                      <span className="inline-flex items-center gap-1.5 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] text-emerald-500">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        <span>Running Live Here</span>
                      </span>
                    ) : null}
                  </div>

                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {project.tagline}
                  </p>

                  <ProjectBlueprintVisual project={project} compact />

                  <ul className="flex flex-wrap gap-1.5" aria-label={`${project.name} tech stack`}>
                    {project.stack.map((tech) => (
                      <li
                        key={tech}
                        className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]"
                      >
                        {tech}
                      </li>
                    ))}
                  </ul>

                  <div className="space-y-3 border-t border-[var(--border-hairline)] pt-4 text-xs leading-relaxed">
                    <div>
                      <h4 className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                        Problem
                      </h4>
                      <p className="mt-1 text-[var(--text-secondary)]">{project.problem}</p>
                    </div>

                    <div>
                      <h4 className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                        Architecture
                      </h4>
                      <p className="mt-1 text-[var(--text-secondary)]">{project.architecture}</p>
                    </div>

                    <div>
                      <h4 className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                        Key Tradeoffs
                      </h4>
                      <ul className="mt-1.5 space-y-1.5 text-[var(--text-muted)]">
                        {project.tradeoffs.map((tradeoff) => (
                          <li key={tradeoff} className="flex items-start gap-2">
                            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-500" />
                            <span>{tradeoff}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                {project.repoUrl || project.liveUrl ? (
                  <div className="flex items-center gap-4 border-t border-[var(--border-hairline)] pt-3 text-xs">
                    {project.repoUrl ? (
                      <a
                        href={project.repoUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => {
                          e.stopPropagation();
                          trackEvent("project_click", project.id, { link: "repo" });
                        }}
                        className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)] hover:text-emerald-500"
                      >
                        <span>Repository</span>
                        <ArrowUpRightIcon className="h-3.5 w-3.5" />
                      </a>
                    ) : null}
                    {project.liveUrl ? (
                      <a
                        href={project.liveUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => {
                          e.stopPropagation();
                          trackEvent("project_click", project.id, { link: "live" });
                        }}
                        className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)] hover:text-emerald-500"
                      >
                        <span>Live Site</span>
                        <ArrowUpRightIcon className="h-3.5 w-3.5" />
                      </a>
                    ) : null}
                  </div>
                ) : null}
              </article>
            ))}
          </div>

          {additionalProjects.length > 0 ? (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setShowAllMobile((prev) => !prev)}
                className="min-h-[44px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-4 py-2 font-mono text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-emerald-500/50 hover:text-[var(--text-primary)] cursor-pointer"
              >
                {showAllMobile
                  ? "Show fewer case studies"
                  : `Show ${additionalProjects.length} more case studies (${additionalProjects.map((p) => p.name).join(" · ")})`}
              </button>
            </div>
          ) : null}
        </div>
      </section>
    );
  }

  const archiveProject = manualArchiveId
    ? additionalProjects.find((p) => p.id === manualArchiveId) ?? null
    : null;
  const activeProject =
    archiveProject ?? featuredProjects[scrollFeaturedIdx] ?? featuredProjects[0];

  if (!activeProject) return null;

  const activeNumber =
    PROJECTS.findIndex((p) => p.id === activeProject.id) + 1;

  return (
    <section
      id="projects"
      ref={trackRef}
      aria-labelledby="projects-heading"
      className="relative h-[520vh] scroll-mt-[var(--chrome-height,88px)] border-b border-[var(--border-hairline)]"
    >
      <div className="sticky top-[var(--chrome-height,88px)] h-[calc(100svh-var(--chrome-height,88px))] min-h-[580px] overflow-hidden bg-blueprint-grid">
        <div className="mx-auto flex h-full max-w-6xl flex-col justify-between px-4 py-5 sm:px-6 lg:pr-24">
          {/* Top Case Study Deck Header + 9-Project Index Switcher */}
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-3">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-emerald-500">
                {chapter5?.eyebrow}
              </p>
              <h2
                id="projects-heading"
                className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] xl:text-3xl"
              >
                {chapter5?.heading}
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="Case study index"
              className="flex flex-wrap items-center gap-1.5"
            >
              {featuredProjects.map((project, idx) => {
                const isSelected = !archiveProject && scrollFeaturedIdx === idx;
                return (
                  <button
                    key={project.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => {
                      setManualArchiveId(null);
                      scrollToProjects(idx);
                    }}
                    className={`rounded border px-2 py-1 font-mono text-[10px] transition-colors cursor-pointer ${
                      isSelected
                        ? "border-emerald-500 bg-emerald-500/15 font-semibold text-[var(--text-primary)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {String(idx + 1).padStart(2, "0")} {project.name.split(" ")[0]}
                  </button>
                );
              })}

              <span className="mx-1 h-4 w-[1px] bg-[var(--border-hairline)]" aria-hidden="true" />

              {additionalProjects.map((project, idx) => {
                const isSelected = archiveProject?.id === project.id;
                const num = featuredProjects.length + idx + 1;
                return (
                  <button
                    key={project.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => {
                      trackEvent("project_click", project.id, { source: "archive_tab" });
                      setManualArchiveId(project.id);
                    }}
                    className={`rounded border px-2 py-1 font-mono text-[10px] transition-colors cursor-pointer ${
                      isSelected
                        ? "border-[var(--accent-amber)] bg-[var(--accent-amber-soft)] font-semibold text-[var(--accent-amber)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {String(num).padStart(2, "0")} {project.name.split(" ")[0]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Center 12-Col Case Study Spotlight */}
          <div className="my-auto grid grid-cols-12 items-center gap-6 py-3 overflow-hidden">
            <article
              key={activeProject.id}
              onClick={() => trackEvent("project_click", activeProject.id)}
              className="col-span-6 flex max-h-full flex-col justify-between space-y-3 overflow-y-auto pr-2"
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                    05.{String(activeNumber).padStart(2, "0")} // {activeProject.category}
                  </p>
                  {activeProject.isThisServer ? (
                    <span className="inline-flex items-center gap-1.5 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-500">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      <span>Running Live Here</span>
                    </span>
                  ) : null}
                </div>

                <h3 className="font-display text-3xl font-bold tracking-tight text-[var(--text-primary)] xl:text-[34px]">
                  {activeProject.name}
                </h3>

                <p className="text-xs leading-relaxed text-[var(--text-secondary)] xl:text-sm">
                  {activeProject.tagline}
                </p>

                <ul className="flex flex-wrap gap-1.5" aria-label={`${activeProject.name} tech stack`}>
                  {activeProject.stack.map((tech) => (
                    <li
                      key={tech}
                      className="rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]"
                    >
                      {tech}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)]/95 p-4 text-xs leading-relaxed">
                <div>
                  <h4 className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    Problem
                  </h4>
                  <p className="mt-0.5 text-[var(--text-secondary)]">{activeProject.problem}</p>
                </div>

                <div>
                  <h4 className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    Architecture
                  </h4>
                  <p className="mt-0.5 text-[var(--text-secondary)]">{activeProject.architecture}</p>
                </div>

                <div>
                  <h4 className="font-mono text-[10px] uppercase tracking-wider text-emerald-500">
                    Key Tradeoffs
                  </h4>
                  <ul className="mt-1 space-y-1 text-[var(--text-muted)]">
                    {activeProject.tradeoffs.map((tradeoff) => (
                      <li key={tradeoff} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-500" />
                        <span>{tradeoff}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5 text-xs">
                <div className="flex items-center gap-4">
                  {activeProject.repoUrl ? (
                    <a
                      href={activeProject.repoUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => {
                        e.stopPropagation();
                        trackEvent("project_click", activeProject.id, { link: "repo" });
                      }}
                      className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[var(--text-primary)] hover:text-emerald-500"
                    >
                      <span>Repository</span>
                      <ArrowUpRightIcon className="h-3.5 w-3.5" />
                    </a>
                  ) : null}
                  {activeProject.liveUrl ? (
                    <a
                      href={activeProject.liveUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => {
                        e.stopPropagation();
                        trackEvent("project_click", activeProject.id, { link: "live" });
                      }}
                      className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[var(--text-primary)] hover:text-emerald-500"
                    >
                      <span>Live Site</span>
                      <ArrowUpRightIcon className="h-3.5 w-3.5" />
                    </a>
                  ) : null}
                </div>

                {archiveProject ? (
                  <button
                    type="button"
                    onClick={() => setManualArchiveId(null)}
                    className="font-mono text-[10px] text-emerald-500 underline underline-offset-2 cursor-pointer"
                  >
                    Return to scroll deck
                  </button>
                ) : null}
              </div>
            </article>

            <div className="col-span-6">
              <ProjectBlueprintVisual project={activeProject} />
            </div>
          </div>

          {/* Bottom Deck Progress Bar (clears bottom-left giant chapter counter) */}
          <div className="flex items-center justify-end gap-4 border-t border-[var(--border-hairline)] pt-2.5 pl-64 font-mono text-[10px] text-[var(--text-muted)]">
            <span className="tabular-nums">
              {archiveProject
                ? `ARCHIVE // ${String(activeNumber).padStart(2, "0")} OF ${String(PROJECTS.length).padStart(2, "0")}`
                : `SCROLL DECK // ${String(scrollFeaturedIdx + 1).padStart(2, "0")} OF ${String(featuredProjects.length).padStart(2, "0")} FLAGSHIP`}
            </span>
            <div className="h-1 flex-1 max-w-xs overflow-hidden rounded-full bg-[var(--border-hairline)]">
              <div
                className="h-full bg-emerald-500 transition-[width] duration-150"
                style={{ width: `${Math.round(deckProgress * 100)}%` }}
              />
            </div>
            <span className="hidden xl:inline">SCROLL TO STEP · OR PICK 01–09</span>
          </div>
        </div>
      </div>
    </section>
  );
}
