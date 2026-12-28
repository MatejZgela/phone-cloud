import { Suspense, lazy } from "react";
import {
  BOOKING_URL,
  EXPERIENCE,
  MAILTO_INTRO_URL,
  PROFILE,
} from "../data/profile";
import { PROJECTS } from "../data/projects";
import { trackEvent } from "../lib/analytics";
import { useOsStore } from "../stores/useOsStore";
import { HandoffKitMenu } from "./HandoffKitMenu";
import { ArrowLeftIcon, CalendarIcon, CameraIcon, DownloadIcon } from "./Icons";
import { ArchitectureScreen } from "./os/ArchitectureScreen";
import { ProjectDiagram } from "./os/ProjectDiagram";
import { TelemetryScreen } from "./os/TelemetryScreen";

const WebCryptoChunkLab = lazy(() =>
  import("./labs/WebCryptoChunkLab").then((m) => ({ default: m.WebCryptoChunkLab })),
);
const RayCastingGeofenceLab = lazy(() =>
  import("./labs/RayCastingGeofenceLab").then((m) => ({ default: m.RayCastingGeofenceLab })),
);
const CognismArchitectureLab = lazy(() =>
  import("./labs/CognismArchitectureLab").then((m) => ({ default: m.CognismArchitectureLab })),
);
const PrReviewLab = lazy(() =>
  import("./labs/PrReviewLab").then((m) => ({ default: m.PrReviewLab })),
);
const SignedLedgerPanel = lazy(() =>
  import("./SignedLedgerPanel").then((m) => ({ default: m.SignedLedgerPanel })),
);

export function DesktopWideReader() {
  const currentScreen = useOsStore((s) => s.currentScreen);
  const selectedItemId = useOsStore((s) => s.selectedItemId);
  const activeLabId = useOsStore((s) => s.activeLabId);
  const setWideReaderOpen = useOsStore((s) => s.setWideReaderOpen);
  const openLab = useOsStore((s) => s.openLab);
  const openApp = useOsStore((s) => s.openApp);

  const activeProject =
    PROJECTS.find((p) => p.id === selectedItemId) ??
    PROJECTS.find((p) => p.featured) ??
    PROJECTS[0];
  const activeExperience =
    EXPERIENCE.find((e) => e.id === selectedItemId) ?? EXPERIENCE[0];

  const introHref = BOOKING_URL || MAILTO_INTRO_URL;

  return (
    <aside
      aria-label="Expanded reading stage"
      className="hidden lg:flex h-[clamp(540px,calc(100dvh-116px),680px)] w-full max-w-[620px] flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)]/96 shadow-2xl"
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 px-5 py-3">
        <button
          type="button"
          onClick={() => setWideReaderOpen(false)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1 font-mono text-[10.5px] text-[var(--text-secondary)] transition-colors hover:border-white/25 hover:text-[var(--text-primary)]"
        >
          <ArrowLeftIcon className="h-3 w-3" />
          <span>Profile Card</span>
        </button>

        <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
          Wide Reader · {currentScreen}
        </span>
      </div>

      <div className="os-scroll-hidden flex-1 min-h-0 p-5 space-y-4">
        {currentScreen === "projects" && activeProject ? (
          <>
            <div>
              <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-[var(--text-muted)]">
                <span className="uppercase tracking-wider text-emerald-400">
                  {activeProject.category}
                </span>
                <span>
                  {activeProject.year} · {activeProject.roleScope}
                </span>
              </div>
              <h2 className="mt-1 text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                {activeProject.name}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                {activeProject.tagline}
              </p>
            </div>

            {activeProject.labId ? (
              <div className="space-y-2">
                {activeLabId === activeProject.labId ? (
                  <Suspense
                    fallback={
                      <div className="rounded-lg border border-[var(--border-hairline)] p-4 font-mono text-xs text-[var(--text-muted)]">
                        Loading interactive lab…
                      </div>
                    }
                  >
                    {activeProject.labId === "webcrypto" ? (
                      <WebCryptoChunkLab />
                    ) : activeProject.labId === "cognism-adapter" ? (
                      <CognismArchitectureLab />
                    ) : (
                      <RayCastingGeofenceLab />
                    )}
                  </Suspense>
                ) : (
                  <button
                    type="button"
                    onClick={() => openLab(activeProject.labId!, activeProject.id)}
                    className="w-full cursor-pointer rounded-lg border border-emerald-500/45 bg-emerald-500/10 px-4 py-2.5 font-mono text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20"
                  >
                    {activeProject.labLabel ?? "Launch Live Proof"} →
                  </button>
                )}
              </div>
            ) : null}

            {activeProject.diagram ? <ProjectDiagram diagram={activeProject.diagram} /> : null}

            {activeProject.adr ? (
              <div className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[#06080a] p-4 text-xs leading-relaxed">
                <h3 className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-emerald-400">
                  {activeProject.adr.title}
                </h3>
                <p className="text-[var(--text-muted)]">
                  <strong className="text-[var(--text-secondary)]">Context:</strong>{" "}
                  {activeProject.adr.context}
                </p>
                <div>
                  <strong className="text-amber-300">Options Rejected:</strong>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-[var(--text-muted)]">
                    {activeProject.adr.rejected.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </div>
                <p className="text-[var(--text-secondary)]">
                  <strong className="text-emerald-300">Decision:</strong>{" "}
                  {activeProject.adr.decision}
                </p>
                <p className="text-emerald-300">
                  <strong>Outcome:</strong> {activeProject.adr.outcome}
                </p>
                {activeProject.adr.codeDiff ? (
                  <div className="mt-2 grid grid-cols-1 gap-2 border-t border-[var(--border-hairline)] pt-2 font-mono text-[10px]">
                    <p className="text-[var(--text-muted)]">
                      {activeProject.adr.codeDiff.caption}
                    </p>
                    <pre className="overflow-x-auto rounded border border-rose-500/25 bg-rose-500/[0.05] p-2.5 text-rose-200/90">
                      {activeProject.adr.codeDiff.before}
                    </pre>
                    <pre className="overflow-x-auto rounded border border-emerald-500/25 bg-emerald-500/[0.05] p-2.5 text-emerald-200/90">
                      {activeProject.adr.codeDiff.after}
                    </pre>
                  </div>
                ) : null}
              </div>
            ) : null}

            {activeProject.deepDive && activeProject.deepDive.length > 0 ? (
              <section
                aria-label="Engineering deep dive"
                className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-inset)]/60 p-4"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
                  <h3 className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-emerald-400">
                    Engineering Deep Dive
                  </h3>
                  <span className="font-mono text-[9.5px] text-[var(--text-muted)]">
                    {activeProject.deepDive.length} initiatives
                  </span>
                </div>
                <div className="space-y-3">
                  {activeProject.deepDive.map((item) => (
                    <article
                      key={item.title}
                      className="space-y-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 text-xs leading-relaxed"
                    >
                      <h4 className="font-semibold text-[var(--text-primary)]">{item.title}</h4>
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
                        <strong className="text-amber-300">Decision &amp; Tradeoff:</strong>{" "}
                        {item.decision} {item.tradeoff}
                      </p>
                      <p className="text-emerald-300">
                        <strong>Outcome:</strong> {item.outcome}
                      </p>
                    </article>
                  ))}
                </div>
              </section>
            ) : null}
          </>
        ) : currentScreen === "experience" && activeExperience ? (
          <div className="space-y-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
                {activeExperience.period} · {activeExperience.location}
              </p>
              <h2 className="mt-1 text-xl font-semibold text-[var(--text-primary)]">
                {activeExperience.organization}
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">{activeExperience.role}</p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {activeExperience.metrics.map((m) => (
                <div
                  key={m.label}
                  className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3 text-center font-mono"
                >
                  <span className="block text-base font-semibold text-emerald-400">
                    {m.value}
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">{m.label}</span>
                </div>
              ))}
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              {activeExperience.summary}
            </p>
            <ul className="list-disc space-y-2 pl-5 text-xs leading-relaxed text-[var(--text-muted)]">
              {activeExperience.outcomes.map((outcome) => (
                <li key={outcome}>{outcome}</li>
              ))}
            </ul>

            {activeExperience.id === "cognism" ? (
              <div className="space-y-2 pt-1">
                {activeLabId === "pr-review" ? (
                  <Suspense
                    fallback={
                      <div className="rounded-lg border border-[var(--border-hairline)] p-4 font-mono text-xs text-[var(--text-muted)]">
                        Loading Staff PR Review Sandbox…
                      </div>
                    }
                  >
                    <PrReviewLab />
                  </Suspense>
                ) : (
                  <button
                    type="button"
                    onClick={() => openLab("pr-review", "cognism")}
                    className="w-full cursor-pointer rounded-lg border border-emerald-500/45 bg-emerald-500/10 px-4 py-2 font-mono text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20"
                  >
                    Launch Staff PR Review Sandbox →
                  </button>
                )}
              </div>
            ) : null}
          </div>
        ) : currentScreen === "architecture" ? (
          <ArchitectureScreen />
        ) : currentScreen === "telemetry" ? (
          <TelemetryScreen />
        ) : currentScreen === "actuator" ? (
          <Suspense
            fallback={
              <p className="font-mono text-xs text-[var(--text-muted)]">
                Loading signed audit ledger…
              </p>
            }
          >
            <SignedLedgerPanel />
          </Suspense>
        ) : null}
      </div>

      {/* Pinned 44px Conversion Footer */}
      <footer className="flex h-[44px] shrink-0 items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]/85 px-4 font-mono text-[10px]">
        <div className="flex items-center gap-2">
          <a
            href={introHref}
            target={BOOKING_URL ? "_blank" : undefined}
            rel={BOOKING_URL ? "noreferrer" : undefined}
            onClick={() => trackEvent("external_link", "wide-reader-book")}
            className="inline-flex items-center gap-1 rounded border border-emerald-400/50 bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-500"
          >
            <CalendarIcon className="h-3 w-3" />
            <span>{BOOKING_URL ? "Book 15m" : "Intro"}</span>
          </a>
          <a
            href={PROFILE.cvPath}
            download={PROFILE.cvDownloadName}
            onClick={() => trackEvent("cv_download", "wide-reader")}
            className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 py-1 text-[var(--text-secondary)] hover:border-emerald-500/45 hover:text-[var(--text-primary)]"
          >
            <DownloadIcon className="h-3 w-3" />
            <span>CV</span>
          </a>
          <HandoffKitMenu compact openUp />
        </div>

        <button
          type="button"
          onClick={() => openApp("actuator")}
          className="inline-flex cursor-pointer items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-amber-300 hover:border-amber-400"
        >
          <CameraIcon className="h-3 w-3" />
          <span>Ping Desk</span>
        </button>
      </footer>
    </aside>
  );
}
