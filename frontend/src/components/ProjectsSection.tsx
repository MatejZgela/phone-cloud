import { useState } from "react";
import { PROJECTS } from "../data/projects";
import { trackEvent } from "../lib/analytics";
import { ArrowUpRightIcon } from "./Icons";

export function ProjectsSection() {
  const [showAll, setShowAll] = useState(false);

  const featuredProjects = PROJECTS.filter((p) => p.featured !== false);
  const additionalProjects = PROJECTS.filter((p) => p.featured === false);
  const visibleProjects = showAll ? PROJECTS : featuredProjects;

  return (
    <section
      id="projects"
      aria-labelledby="projects-heading"
      className="border-b border-[var(--border-hairline)] py-12 sm:py-16"
    >
      <div className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6">
        <div className="space-y-2 max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-wider text-emerald-500">
            Selected Case Studies
          </p>
          <h2
            id="projects-heading"
            className="text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl"
          >
            Production Systems &amp; Engineering Tradeoffs
          </h2>
          <p className="text-sm leading-relaxed text-[var(--text-muted)]">
            Problems, system boundaries, and concrete architectural tradeoffs across full-stack,
            cryptographic, geospatial, mobile, and bare-metal projects.
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          {visibleProjects.map((project) => (
            <article
              key={project.id}
              onClick={() => trackEvent("project_click", project.id)}
              className="flex flex-col justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 sm:p-6 space-y-5"
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[11px] text-[var(--text-muted)]">
                      {project.category}
                    </p>
                    <h3 className="mt-0.5 text-base font-semibold tracking-tight text-[var(--text-primary)]">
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
              onClick={() => setShowAll((prev) => !prev)}
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-4 py-2 font-mono text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-emerald-500/50 hover:text-[var(--text-primary)] cursor-pointer"
            >
              {showAll
                ? "Show fewer case studies"
                : `Show ${additionalProjects.length} more case studies (${additionalProjects.map((p) => p.name).join(" · ")})`}
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
