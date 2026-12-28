import { Suspense, lazy, useEffect, useState } from "react";
import { BOOKING_URL } from "../../data/profile";
import { PROJECTS, type ProjectCaseStudy } from "../../data/projects";
import { trackEvent } from "../../lib/analytics";
import { ROLE_LENSES, sortProjectsForLens } from "../../lib/roleLens";
import { useOsStore } from "../../stores/useOsStore";
import {
  ArrowUpRightIcon,
  CalendarIcon,
  CameraIcon,
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
} from "../Icons";
import { ProjectDiagram } from "./ProjectDiagram";

const WebCryptoChunkLab = lazy(() =>
  import("../labs/WebCryptoChunkLab").then((m) => ({ default: m.WebCryptoChunkLab })),
);
const RayCastingGeofenceLab = lazy(() =>
  import("../labs/RayCastingGeofenceLab").then((m) => ({ default: m.RayCastingGeofenceLab })),
);
const CognismArchitectureLab = lazy(() =>
  import("../labs/CognismArchitectureLab").then((m) => ({ default: m.CognismArchitectureLab })),
);

export function CaseStudiesScreen() {
  const selectedItemId = useOsStore((s) => s.selectedItemId);
  const setSelectedItemId = useOsStore((s) => s.setSelectedItemId);
  const activeLabId = useOsStore((s) => s.activeLabId);
  const openLab = useOsStore((s) => s.openLab);
  const openApp = useOsStore((s) => s.openApp);
  const roleLens = useOsStore((s) => s.roleLens);
  const setRoleLens = useOsStore((s) => s.setRoleLens);

  const orderedFlagships = sortProjectsForLens(
    PROJECTS.filter((project) => project.featured),
    roleLens,
  );
  const moreProjects = PROJECTS.filter((project) => !project.featured);

  const [expandedId, setExpandedId] = useState<string | null>(() => {
    if (selectedItemId && PROJECTS.some((p) => p.id === selectedItemId)) {
      return selectedItemId;
    }
    return orderedFlagships[0]?.id ?? null;
  });
  const [showMore, setShowMore] = useState(() =>
    Boolean(selectedItemId && moreProjects.some((p) => p.id === selectedItemId)),
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedItemId) return;
    if (PROJECTS.some((p) => p.id === selectedItemId)) {
      setExpandedId(selectedItemId);
      if (moreProjects.some((p) => p.id === selectedItemId)) {
        setShowMore(true);
      }
    }
  }, [moreProjects, selectedItemId]);

  function toggleProject(id: string) {
    const next = expandedId === id ? null : id;
    setExpandedId(next);
    setSelectedItemId(next, false);
    if (next !== null) {
      trackEvent("project_click", id);
    }
  }

  async function handleCopyLink(id: string) {
    const url = `${window.location.origin}${window.location.pathname}${window.location.search}#projects/${id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  function renderProjectItem(project: ProjectCaseStudy) {
    const isExpanded = expandedId === project.id;
    const primaryTech = project.stack[0] ?? "TypeScript";
    const showInlineLab = project.labId && activeLabId === project.labId;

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
              <div className="flex items-center gap-1.5">
                {project.roleScope ? (
                  <span className="shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-1.5 py-0.5 font-mono text-[8.5px] text-[var(--text-muted)]">
                    {project.roleScope}
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => void handleCopyLink(project.id)}
                  aria-label={`Copy deep link to ${project.name}`}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-1.5 py-0.5 font-mono text-[8.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  {copiedId === project.id ? (
                    <CheckIcon className="h-2.5 w-2.5 text-emerald-400" />
                  ) : (
                    <CopyIcon className="h-2.5 w-2.5" />
                  )}
                  <span>{copiedId === project.id ? "Copied" : "Link"}</span>
                </button>
              </div>
            </div>
            <p className="text-[var(--text-secondary)]">{project.tagline}</p>

            {project.diagram ? <ProjectDiagram diagram={project.diagram} /> : null}

            {project.labId ? (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() =>
                    openLab(
                      showInlineLab ? null : project.labId!,
                      project.id,
                    )
                  }
                  className="w-full cursor-pointer rounded-md border border-emerald-500/45 bg-emerald-500/10 px-2.5 py-1.5 font-mono text-[10px] font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20"
                >
                  {showInlineLab
                    ? "Close Live Proof Lab"
                    : `${project.labLabel ?? "Launch Live Proof"} →`}
                </button>
                {showInlineLab ? (
                  <div className="lg:hidden">
                    <Suspense
                      fallback={
                        <div className="rounded border border-[var(--border-hairline)] p-2 font-mono text-[10px] text-[var(--text-muted)]">
                          Loading interactive lab…
                        </div>
                      }
                    >
                      {project.labId === "webcrypto" ? (
                        <WebCryptoChunkLab />
                      ) : project.labId === "cognism-adapter" ? (
                        <CognismArchitectureLab />
                      ) : (
                        <RayCastingGeofenceLab />
                      )}
                    </Suspense>
                  </div>
                ) : null}
              </div>
            ) : null}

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

            {project.adr ? (
              <div className="space-y-1.5 rounded-lg border border-[var(--border-hairline)] bg-[#06080a] p-2.5 text-[10px]">
                <p className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-emerald-400">
                  {project.adr.title}
                </p>
                <p className="text-[var(--text-muted)]">
                  <strong className="text-[var(--text-secondary)]">Context:</strong>{" "}
                  {project.adr.context}
                </p>
                <div>
                  <strong className="text-amber-300">Rejected:</strong>
                  <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-[var(--text-muted)]">
                    {project.adr.rejected.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </div>
                <p className="text-[var(--text-secondary)]">
                  <strong className="text-emerald-300">Decision:</strong>{" "}
                  {project.adr.decision}
                </p>
                <p className="text-emerald-300/95">
                  <strong>Outcome:</strong> {project.adr.outcome}
                </p>
                {project.adr.codeDiff ? (
                  <div className="mt-1.5 space-y-1.5 border-t border-[var(--border-hairline)] pt-1.5 font-mono text-[9px]">
                    <p className="text-[var(--text-muted)]">{project.adr.codeDiff.caption}</p>
                    <pre className="overflow-x-auto rounded border border-rose-500/25 bg-rose-500/[0.05] p-1.5 text-rose-200/90">
                      {project.adr.codeDiff.before}
                    </pre>
                    <pre className="overflow-x-auto rounded border border-emerald-500/25 bg-emerald-500/[0.05] p-1.5 text-emerald-200/90">
                      {project.adr.codeDiff.after}
                    </pre>
                  </div>
                ) : null}
              </div>
            ) : null}

            {project.deepDive && project.deepDive.length > 0 ? (
              <details className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-2 text-[10px]">
                <summary className="cursor-pointer select-none font-mono text-[9.5px] font-semibold uppercase tracking-wider text-emerald-400">
                  Engineering Deep Dive ({project.deepDive.length} initiatives)
                </summary>
                <div className="mt-2 space-y-2.5 border-t border-[var(--border-hairline)] pt-2 leading-relaxed">
                  {project.deepDive.map((item) => (
                    <div key={item.title} className="space-y-1">
                      <p className="font-semibold text-[var(--text-primary)]">{item.title}</p>
                      <p className="text-[var(--text-muted)]">
                        <strong className="text-[var(--text-secondary)]">Context:</strong>{" "}
                        {item.context}
                      </p>
                      <p className="text-[var(--text-muted)]">
                        <strong className="text-[var(--text-secondary)]">Constraints:</strong>{" "}
                        {item.constraints}
                      </p>
                      <p className="text-[var(--text-secondary)]">
                        <strong className="text-[var(--text-primary)]">Ownership:</strong>{" "}
                        {item.contribution}
                      </p>
                      <p className="text-[var(--text-muted)]">
                        <strong className="text-amber-300">Tradeoff:</strong> {item.tradeoff}
                      </p>
                      <p className="text-emerald-300">
                        <strong>Outcome:</strong> {item.outcome}
                      </p>
                    </div>
                  ))}
                </div>
              </details>
            ) : null}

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
                <div className="flex flex-wrap gap-1.5">
                  <a
                    href={
                      BOOKING_URL
                        ? `${BOOKING_URL}${BOOKING_URL.includes("?") ? "&" : "?"}notes=${encodeURIComponent(`Walkthrough: ${project.name}`)}`
                        : `mailto:mat.zgela@gmail.com?subject=${encodeURIComponent(`Architecture walkthrough request: ${project.name}`)}`
                    }
                    target={BOOKING_URL ? "_blank" : undefined}
                    rel={BOOKING_URL ? "noreferrer" : undefined}
                    onClick={() => trackEvent("external_link", `walkthrough-${project.id}`)}
                    className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 font-mono text-[10px] text-emerald-300 transition-colors hover:border-emerald-400"
                  >
                    <CalendarIcon className="h-3 w-3" />
                    <span>{BOOKING_URL ? "Book 15-Min Walkthrough" : "Request Walkthrough"}</span>
                    <ArrowUpRightIcon className="h-3 w-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => openApp("actuator")}
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-amber-500/35 bg-amber-500/10 px-2 py-1 font-mono text-[10px] text-amber-300 hover:border-amber-400"
                  >
                    <CameraIcon className="h-3 w-3" />
                    <span>Ping Desk</span>
                  </button>
                </div>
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

      {/* Role Lens Allowlist Switcher */}
      <div
        role="group"
        aria-label="Filter project order by role lens"
        className="mb-1.5 flex shrink-0 gap-1 overflow-x-auto pb-0.5 font-mono text-[9px]"
      >
        {ROLE_LENSES.map((lens) => (
          <button
            key={lens.id}
            type="button"
            aria-pressed={roleLens === lens.id}
            onClick={() => setRoleLens(lens.id)}
            className={`shrink-0 cursor-pointer rounded border px-1.5 py-0.5 transition-colors ${
              roleLens === lens.id
                ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            {lens.shortLabel}
          </button>
        ))}
      </div>

      <div className="relative flex-1 min-h-0 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)]">
        <div className="os-scroll-hidden h-full w-full">
          <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)]/40 px-3 py-1.5 font-mono text-[9px] uppercase tracking-wider text-emerald-400">
            Flagship ({orderedFlagships.length})
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            {orderedFlagships.map(renderProjectItem)}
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
