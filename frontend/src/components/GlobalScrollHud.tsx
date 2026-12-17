import { SCROLL_CHAPTERS } from "../data/profile";
import type { ChapterIndex } from "../lib/scrollytelling";
import { useConsentStore } from "../stores/useConsentStore";
import { useStageStore } from "../stores/useStageStore";

export function GlobalScrollHud() {
  const isPinnedMode = useStageStore((s) => s.isPinnedMode);
  const activeChapter = useStageStore((s) => s.activeChapter);
  const isClimax = useStageStore((s) => s.isClimax);
  const hudVisible = useStageStore((s) => s.hudVisible);
  const scrollToChapter = useStageStore((s) => s.scrollToChapter);
  const consent = useConsentStore((s) => s.consent);

  if (!isPinnedMode) return null;

  const activeMeta = SCROLL_CHAPTERS[activeChapter] ?? SCROLL_CHAPTERS[0];

  return (
    <>
      {/* Global Right-Edge Vertical Chapter Rail (01-06) */}
      <nav
        aria-label="Story chapters"
        className={`fixed right-4 top-1/2 z-40 hidden -translate-y-1/2 flex-col items-end gap-3 transition-opacity duration-300 lg:flex xl:right-6 ${
          isClimax ? "stage-obsidian dark" : ""
        } ${hudVisible ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`}
      >
        <div className="relative flex flex-col items-end gap-3">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-2 bottom-2 right-[3.5px] w-[1px] bg-[var(--border-hairline)]"
          />

          {SCROLL_CHAPTERS.map((chapter, idx) => {
            const ch = idx as ChapterIndex;
            const isCurrent = activeChapter === ch;
            return (
              <button
                key={chapter.id}
                type="button"
                onClick={() => scrollToChapter(ch)}
                aria-label={`Jump to chapter ${chapter.code}: ${chapter.label}`}
                aria-current={isCurrent ? "step" : undefined}
                className="group relative flex items-center gap-2 font-mono text-[9.5px] uppercase tracking-wider cursor-pointer"
              >
                <span
                  className={`transition-colors ${
                    isCurrent
                      ? "font-semibold text-emerald-500"
                      : "text-[var(--text-muted)] group-hover:text-[var(--text-primary)]"
                  }`}
                >
                  {chapter.code}{" "}
                  <span className="hidden xl:inline">
                    {isCurrent ? `· ${chapter.label}` : chapter.label}
                  </span>
                </span>
                <span
                  className={`relative z-10 h-2 w-2 rounded-full border transition-all ${
                    isCurrent
                      ? "scale-125 border-emerald-400 bg-emerald-500"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] group-hover:border-[var(--text-muted)]"
                  }`}
                />
              </button>
            );
          })}
        </div>
      </nav>

      {/* Global Bottom-Left Giant Editorial Serif Counter */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed left-6 z-40 hidden items-end gap-3 transition-all duration-300 lg:flex ${
          consent === "undecided" ? "bottom-24" : "bottom-5"
        } ${isClimax ? "stage-obsidian dark" : ""} ${
          hudVisible ? "opacity-100" : "opacity-0"
        }`}
      >
        <span className="font-display text-5xl font-bold leading-none tabular-nums text-[var(--text-primary)]/90">
          {activeMeta?.code ?? "01"}
        </span>
        <div className="pb-1 font-mono text-[9px] uppercase tracking-widest leading-tight text-[var(--text-muted)]">
          <span className="block text-[var(--text-secondary)]">
            STATION: PULA, HR //
          </span>
          <span className="tabular-nums">44.8683° N, 13.8481° E</span>
        </div>
      </div>
    </>
  );
}
