import { Suspense, lazy, useEffect, useState } from "react";
import { EXPERIENCE } from "../../data/profile";
import { useOsStore } from "../../stores/useOsStore";
import { CheckIcon, ChevronDownIcon, CopyIcon } from "../Icons";

const PrReviewLab = lazy(() =>
  import("../labs/PrReviewLab").then((m) => ({ default: m.PrReviewLab })),
);

export function ExperienceScreen() {
  const selectedItemId = useOsStore((s) => s.selectedItemId);
  const setSelectedItemId = useOsStore((s) => s.setSelectedItemId);
  const activeLabId = useOsStore((s) => s.activeLabId);
  const openApp = useOsStore((s) => s.openApp);
  const openLab = useOsStore((s) => s.openLab);

  const [expandedId, setExpandedId] = useState<string | null>(() => {
    if (selectedItemId && EXPERIENCE.some((e) => e.id === selectedItemId)) {
      return selectedItemId;
    }
    return "cognism";
  });
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (selectedItemId && EXPERIENCE.some((e) => e.id === selectedItemId)) {
      setExpandedId(selectedItemId);
    }
  }, [selectedItemId]);

  function toggleExperience(id: string) {
    const next = expandedId === id ? null : id;
    setExpandedId(next);
    setSelectedItemId(next, false);
  }

  async function handleCopyLink(id: string) {
    const url = `${window.location.origin}${window.location.pathname}${window.location.search}#experience/${id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden px-3 pt-2 pb-1">
      <div className="mb-1.5 flex shrink-0 items-center justify-between font-mono text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
        <span>Career Timeline</span>
        <span>4 yrs Cognism • MSc CS</span>
      </div>

      <div className="relative flex-1 min-h-0 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)]">
        <div className="os-scroll-hidden h-full w-full divide-y divide-[var(--border-hairline)]">
          {EXPERIENCE.map((item) => {
            const isExpanded = expandedId === item.id;
            return (
              <article
                key={item.id}
                className={isExpanded ? "bg-[var(--bg-inset)]/60" : undefined}
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => toggleExperience(item.id)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-white/[0.03]"
                >
                  <div className="min-w-0 flex-1">
                    <p
                      title={item.organization}
                      className="truncate text-xs font-semibold text-[var(--text-primary)]"
                    >
                      {item.organization}
                    </p>
                    <p
                      title={item.role}
                      className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]"
                    >
                      {item.role}
                    </p>
                    <div className="mt-1 flex items-center gap-1.5 font-mono text-[9.5px] text-[var(--text-muted)]">
                      <span className="shrink-0 whitespace-nowrap text-emerald-400">
                        {item.period}
                      </span>
                      <span className="shrink-0">•</span>
                      <span title={item.location} className="min-w-0 truncate">
                        {item.location}
                      </span>
                    </div>
                  </div>
                  <ChevronDownIcon
                    className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${
                      isExpanded ? "rotate-180 text-emerald-400" : ""
                    }`}
                  />
                </button>

                {isExpanded ? (
                  <div className="space-y-2.5 border-t border-[var(--border-hairline)] px-3 py-2.5 text-[11px] leading-relaxed">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[var(--text-secondary)]">{item.summary}</p>
                      <button
                        type="button"
                        onClick={() => void handleCopyLink(item.id)}
                        aria-label={`Copy deep link to ${item.organization}`}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-1.5 py-0.5 font-mono text-[8.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        {copiedId === item.id ? (
                          <CheckIcon className="h-2.5 w-2.5 text-emerald-400" />
                        ) : (
                          <CopyIcon className="h-2.5 w-2.5" />
                        )}
                        <span>{copiedId === item.id ? "Copied" : "Link"}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {item.metrics.map((metric) => (
                        <div
                          key={metric.label}
                          className="rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1.5 text-center font-mono"
                        >
                          <span className="block text-[10px] font-semibold text-emerald-400">
                            {metric.value}
                          </span>
                          <span
                            title={metric.label}
                            className="block truncate text-[8.5px] text-[var(--text-muted)]"
                          >
                            {metric.label}
                          </span>
                        </div>
                      ))}
                    </div>

                    <ul className="list-disc space-y-1 pl-4 text-[10.5px] text-[var(--text-muted)]">
                      {item.outcomes.map((outcome) => (
                        <li key={outcome}>{outcome}</li>
                      ))}
                    </ul>

                    {item.id === "cognism" ? (
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            openApp("projects", { itemId: "cognism-architecture" })
                          }
                          className="w-full cursor-pointer rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 font-mono text-[10px] font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20"
                        >
                          View Architecture Case Study →
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openLab(activeLabId === "pr-review" ? null : "pr-review", "cognism")
                          }
                          className="w-full cursor-pointer rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1.5 font-mono text-[10px] text-[var(--text-secondary)] transition-colors hover:border-emerald-500/45 hover:text-emerald-300"
                        >
                          {activeLabId === "pr-review"
                            ? "Close Staff PR Review Sandbox"
                            : "Launch Staff PR Review Sandbox →"}
                        </button>
                        {activeLabId === "pr-review" ? (
                          <div className="lg:hidden">
                            <Suspense
                              fallback={
                                <div className="rounded border border-[var(--border-hairline)] p-2 font-mono text-[10px] text-[var(--text-muted)]">
                                  Loading PR Review Sandbox…
                                </div>
                              }
                            >
                              <PrReviewLab />
                            </Suspense>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>

        {/* Subtle bottom edge fade to frame the 33% peeking row */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-[var(--bg-card)]/90 to-transparent"
        />
      </div>
    </div>
  );
}
