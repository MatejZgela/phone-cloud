import { useState } from "react";
import { PROJECTS, type ProjectCaseStudy } from "../../data/projects";
import { trackEvent } from "../../lib/analytics";
import { ArrowUpRightIcon, ChevronDownIcon } from "../Icons";
import { ProjectDiagram } from "./ProjectDiagram";

export function CaseStudiesScreen() {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showMore, setShowMore] = useState(false);

  const flagshipProjects = PROJECTS.filter((project) => project.featured);
  const moreProjects = PROJECTS.filter((project) => !project.featured);

  function toggleProject(id: string) {
    setExpandedId((prev) => {
      const next = prev === id ? null : id;
      if (next !== null) {
        trackEvent("project_click", id);
      }
      return next;
    });
  }

  function renderProjectItem(project: ProjectCaseStudy) {
    const isExpanded = expandedId === project.id;
    const primaryTech = project.stack[0] ?? "TypeScript";
    return (
      <article
        key={project.id}
        className={isExpanded ? "bg-[var(--bg-inset)]/60" : undefined}
      >
        <button
          type="button"
          aria-expanded={isExpanded}
          onClick={() => toggleProject(project.id)}
          className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-white/[0.03]"
        >
          <div className="min-w-0 flex-1">
            <h3
              title={project.name}
              className="truncate text-xs font-semibold text-[var(--text-primary)]"
            >
              {project.name}
            </h3>
            <div className="mt-0.5 flex items-center gap-2 font-mono text-[9.5px] text-[var(--text-muted)]">
              <span>{project.year}</span>
              <span>•</span>
              <span title={primaryTech} className="truncate text-emerald-400/90">
                {primaryTech}
              </span>
              {project.liveUrl || project.isThisServer ? (
                <>
                  <span>•</span>
                  <span className="shrink-0 text-emerald-400">Live</span>
                </>
              ) : project.repoUrl ? (
                <>
                  <span>•</span>
                  <span className="shrink-0 text-emerald-400/90">OSS</span>
                </>
              ) : (
                <>
                  <span>•</span>
                  <span className="shrink-0 text-amber-300/80">Private</span>
                </>
              )}
            </div>
          </div>
          <ChevronDownIcon
            className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${
              isExpanded ? "rotate-180 text-emerald-400" : ""
            }`}
          />
        </button>

        {isExpanded ? (
          <div className="space-y-2 border-t border-[var(--border-hairline)] px-3 py-2.5 text-[11px] leading-relaxed">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-[9.5px] uppercase tracking-wider text-emerald-400">
                {project.category}
              </p>
              {project.roleScope ? (
                <span className="shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-1.5 py-0.5 font-mono text-[8.5px] text-[var(--text-muted)]">
                  {project.roleScope}
                </span>
              ) : null}
            </div>
            <p className="text-[var(--text-secondary)]">{project.tagline}</p>

            {project.diagram ? <ProjectDiagram diagram={project.diagram} /> : null}

            <div className="flex flex-wrap gap-1">
              {project.stack.map((tech) => (
                <span
                  key={tech}
                  className="rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--text-secondary)]"
                >
                  {tech}
                </span>
              ))}
            </div>

            <div className="space-y-1.5 pt-1">
              <p className="text-[var(--text-muted)]">
                <strong className="font-mono text-[9.5px] uppercase text-amber-400">
                  Problem:{" "}
                </strong>
                {project.problem}
              </p>
              <p className="text-[var(--text-secondary)]">
                <strong className="font-mono text-[9.5px] uppercase text-emerald-400">
                  Architecture:{" "}
                </strong>
                {project.architecture}
              </p>
              <div>
                <p className="font-mono text-[9.5px] uppercase text-[var(--text-muted)]">
                  Key Tradeoffs
                </p>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-[10.5px] text-[var(--text-muted)]">
                  {project.tradeoffs.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            </div>

            {project.repoUrl || project.liveUrl ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {project.repoUrl ? (
                  <a
                    href={project.repoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1 font-mono text-[10px] text-[var(--text-primary)] hover:border-emerald-500/50"
                  >
                    <span>Source Repo</span>
                    <ArrowUpRightIcon className="h-3 w-3" />
                  </a>
                ) : null}
                {project.liveUrl ? (
                  <a
                    href={project.liveUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 font-mono text-[10px] text-emerald-300 hover:border-emerald-400"
                  >
                    <span>Live Site</span>
                    <ArrowUpRightIcon className="h-3 w-3" />
                  </a>
                ) : null}
              </div>
            ) : project.accessNote ? (
              <div className="space-y-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-2">
                <p className="font-mono text-[9.5px] leading-snug text-[var(--text-muted)]">
                  {project.accessNote}
                </p>
                <a
                  href={`mailto:mat.zgela@gmail.com?subject=${encodeURIComponent(`Architecture walkthrough request: ${project.name}`)}`}
                  onClick={() => trackEvent("external_link", `walkthrough-${project.id}`)}
                  className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 font-mono text-[10px] text-emerald-300 transition-colors hover:border-emerald-400"
                >
                  <span>Request Walkthrough</span>
                  <ArrowUpRightIcon className="h-3 w-3" />
                </a>
              </div>
            ) : null}
          </div>
        ) : null}
      </article>
    );
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden px-3 pt-2 pb-1">
      <div className="mb-1.5 flex shrink-0 items-center justify-between font-mono text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
        <span>{PROJECTS.length} Selected Projects</span>
        <span>Web • Mobile • Systems</span>
      </div>

      <div className="relative flex-1 min-h-0 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)]">
        <div className="os-scroll-hidden h-full w-full">
          <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)]/40 px-3 py-1.5 font-mono text-[9px] uppercase tracking-wider text-emerald-400">
            Flagship ({flagshipProjects.length})
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            {flagshipProjects.map(renderProjectItem)}
          </div>

          {moreProjects.length > 0 ? (
            <div className="border-t border-[var(--border-hairline)]">
              <button
                type="button"
                aria-expanded={showMore}
                onClick={() => setShowMore((prev) => !prev)}
                className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 bg-[var(--bg-inset)]/40 px-3 py-2 text-left font-mono text-[10px] uppercase tracking-wider text-[var(--text-secondary)] transition-colors hover:bg-white/[0.04] hover:text-[var(--text-primary)]"
              >
                <span>More Projects ({moreProjects.length})</span>
                <ChevronDownIcon
                  className={`h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform ${
                    showMore ? "rotate-180 text-emerald-400" : ""
                  }`}
                />
              </button>

              {showMore ? (
                <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
                  {moreProjects.map(renderProjectItem)}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Subtle bottom edge fade to frame the peeking row */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-[var(--bg-card)]/90 to-transparent"
        />
      </div>
    </div>
  );
}
