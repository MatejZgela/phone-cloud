import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  ARCHITECTURE_TRADEOFFS,
  PHONE_CLOUD_ACTUATOR_URL,
  PROFILE,
  SCROLL_CHAPTERS,
} from "../data/profile";
import { trackEvent } from "../lib/analytics";
import { formatCooldown } from "../lib/format";
import {
  BEAT_REST_PROGRESS,
  clamp,
  computeBeatOpacity,
  computeBeatTranslateY,
  computeHardwareVisuals,
  getActiveHardwareBeat,
  type ChapterIndex,
  type HardwareBeatIndex,
} from "../lib/scrollytelling";
import { getChromeHeightPx, useViewportModeSync } from "../lib/useViewportMode";
import { useConsentStore } from "../stores/useConsentStore";
import { useStageStore } from "../stores/useStageStore";
import { useTelemetryStore } from "../stores/useTelemetryStore";
import {
  ArrowUpRightIcon,
  DownloadIcon,
  GitHubIcon,
  LinkedInIcon,
  MailIcon,
} from "./Icons";
import { Mi9tHardwareStage } from "./Mi9tHardwareStage";
import { PingDeskCard } from "./PingDeskCard";

function buildInitialViewportStyle(): CSSProperties {
  const visuals = computeHardwareVisuals(0);
  const style: Record<string, string | number> = {
    "--b0-o": computeBeatOpacity(0, 0),
    "--b1-o": computeBeatOpacity(0, 1),
    "--b2-o": computeBeatOpacity(0, 2),
    "--b3-o": computeBeatOpacity(0, 3),
    "--b0-y": `${computeBeatTranslateY(0, 0)}px`,
    "--b1-y": `${computeBeatTranslateY(0, 1)}px`,
    "--b2-y": `${computeBeatTranslateY(0, 2)}px`,
    "--b3-y": `${computeBeatTranslateY(0, 3)}px`,
    "--chassis-tx": visuals.chassisTxPct,
    "--chassis-scale": visuals.chassisScale,
    "--hud-opacity": visuals.hudOpacity,
    "--explode": visuals.explodeFactor,
    "--camera-ext": visuals.cameraExtension,
    "--climax": visuals.climaxFactor,
  };
  return style as CSSProperties;
}

const INITIAL_VIEWPORT_STYLE = buildInitialViewportStyle();

interface RevealBlockProps {
  readonly enabled: boolean;
  readonly children: ReactNode;
  readonly className?: string;
}

function RevealBlock({ enabled, children, className = "" }: RevealBlockProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(
    () => !enabled || typeof IntersectionObserver === "undefined",
  );

  useEffect(() => {
    if (!enabled || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.02, rootMargin: "80px 0px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [enabled]);

  return (
    <div
      ref={ref}
      className={`transition-all duration-500 ease-out ${
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
      } ${className}`}
    >
      {children}
    </div>
  );
}

interface TradeoffInspectorProps {
  readonly selectedId: string;
  readonly onSelect: (id: string) => void;
}

function TradeoffInspector({ selectedId, onSelect }: TradeoffInspectorProps) {
  const activeTradeoff =
    ARCHITECTURE_TRADEOFFS.find((item) => item.id === selectedId) ??
    ARCHITECTURE_TRADEOFFS[0];

  if (!activeTradeoff) return null;

  return (
    <div className="space-y-3">
      <div
        role="tablist"
        aria-label="Architectural tradeoffs"
        className="flex flex-wrap gap-1.5"
      >
        {ARCHITECTURE_TRADEOFFS.map((item) => {
          const isSelected = item.id === activeTradeoff.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelect(item.id)}
              className={`rounded border px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
                isSelected
                  ? "border-emerald-500 bg-emerald-500/10 text-[var(--text-primary)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {item.shortLabel}
            </button>
          );
        })}
      </div>

      <article
        role="tabpanel"
        aria-label={activeTradeoff.title}
        className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 space-y-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
            {activeTradeoff.title}
          </h3>
          {activeTradeoff.id === "no-live-feed" ? (
            <a
              href={PHONE_CLOUD_ACTUATOR_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-600 hover:text-emerald-500 dark:text-emerald-400"
            >
              <span>Inspect server.js</span>
              <ArrowUpRightIcon className="h-3 w-3" />
            </a>
          ) : null}
        </div>

        <p className="text-xs leading-relaxed text-[var(--text-muted)]">
          <span className="font-mono uppercase text-[10px] tracking-wider text-[var(--text-secondary)]">
            Constraint:{" "}
          </span>
          {activeTradeoff.constraint}
        </p>

        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          <span className="font-mono uppercase text-[10px] tracking-wider text-emerald-500">
            Decision:{" "}
          </span>
          {activeTradeoff.decision}
        </p>
      </article>
    </div>
  );
}

export function ScrollytellingStage() {
  const { isPinnedMode, prefersReducedMotion } = useViewportModeSync();
  const [selectedTradeoffId, setSelectedTradeoffId] = useState<string>(
    ARCHITECTURE_TRADEOFFS[0]?.id ?? "battery-cap",
  );
  const [activeBeat, setActiveBeat] = useState<HardwareBeatIndex>(0);

  const trackRef = useRef<HTMLElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);

  const isClimax = useStageStore((s) => s.isClimax);
  const setActiveChapter = useStageStore((s) => s.setActiveChapter);
  const setIsClimax = useStageStore((s) => s.setIsClimax);
  const registerChapterJump = useStageStore((s) => s.registerChapterJump);
  const scrollToChapter = useStageStore((s) => s.scrollToChapter);
  const consent = useConsentStore((s) => s.consent);

  const cooldownDisplaySec = useTelemetryStore((s) => s.cooldownDisplaySec);
  const batteryTempC = useTelemetryStore((s) => s.data?.batteryTempC ?? null);
  const batteryPct = useTelemetryStore((s) => s.data?.batteryPct ?? null);
  const memUsedPct = useTelemetryStore((s) => s.data?.memUsedPct ?? null);
  const uptimeSec = useTelemetryStore((s) => s.data?.uptimeSec ?? null);
  const totalPings = useTelemetryStore((s) => s.data?.totalPings ?? null);

  const scrollToBeat = useCallback((beat: HardwareBeatIndex) => {
    const track = trackRef.current;
    if (!track || typeof window === "undefined") return;

    const chromeHeight = getChromeHeightPx();
    const rect = track.getBoundingClientRect();
    const trackTopDoc = rect.top + window.scrollY;
    const viewportHeight = Math.max(window.innerHeight - chromeHeight, 560);
    const totalScrollable = Math.max(1, track.offsetHeight - viewportHeight);
    const targetY =
      trackTopDoc - chromeHeight + BEAT_REST_PROGRESS[beat] * totalScrollable;

    window.scrollTo({
      top: Math.max(0, Math.round(targetY)),
      behavior: "smooth",
    });
  }, []);

  useEffect(() => {
    if (!isPinnedMode) {
      setIsClimax(false);
      setActiveBeat(0);
      return;
    }

    for (const beat of [0, 1, 2, 3] as const) {
      registerChapterJump(beat as ChapterIndex, () => scrollToBeat(beat));
    }

    const updateFromScroll = () => {
      const track = trackRef.current;
      const viewport = viewportRef.current;
      if (!track || !viewport) return;

      const chromeHeight = getChromeHeightPx();
      const rect = track.getBoundingClientRect();
      const viewportHeight = Math.max(window.innerHeight - chromeHeight, 560);
      if (track.offsetHeight <= viewportHeight) return;

      const totalScrollable = track.offsetHeight - viewportHeight;
      const progress = clamp((chromeHeight - rect.top) / totalScrollable, 0, 1);

      const visuals = computeHardwareVisuals(progress);
      const style = viewport.style;

      for (let i = 0; i < 4; i++) {
        const beat = i as HardwareBeatIndex;
        style.setProperty(`--b${i}-o`, computeBeatOpacity(progress, beat).toFixed(4));
        style.setProperty(
          `--b${i}-y`,
          `${computeBeatTranslateY(progress, beat).toFixed(2)}px`,
        );
      }

      style.setProperty("--chassis-tx", visuals.chassisTxPct.toFixed(3));
      style.setProperty("--chassis-scale", visuals.chassisScale.toFixed(4));
      style.setProperty("--hud-opacity", visuals.hudOpacity.toFixed(4));
      style.setProperty("--explode", visuals.explodeFactor.toFixed(4));
      style.setProperty("--camera-ext", visuals.cameraExtension.toFixed(4));
      style.setProperty("--climax", visuals.climaxFactor.toFixed(4));

      const nextBeat = getActiveHardwareBeat(progress);
      setActiveBeat(nextBeat);

      // Update global active chapter while Act I covers the viewport
      if (rect.bottom > chromeHeight + viewportHeight * 0.45) {
        setActiveChapter(nextBeat as ChapterIndex);
        setIsClimax(visuals.climaxFactor > 0.5);
      } else {
        setIsClimax(false);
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

    if (typeof window !== "undefined") {
      if (window.location.hash === "#architecture") {
        scrollToBeat(2);
      } else if (window.location.hash === "#ping") {
        scrollToBeat(3);
      }
    }

    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });

    return () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      for (const beat of [0, 1, 2, 3] as const) {
        registerChapterJump(beat as ChapterIndex, null);
      }
      setIsClimax(false);
    };
  }, [
    isPinnedMode,
    registerChapterJump,
    scrollToBeat,
    setActiveChapter,
    setIsClimax,
  ]);

  const email = useMemo(() => PROFILE.links.find((l) => l.id === "email"), []);
  const github = useMemo(() => PROFILE.links.find((l) => l.id === "github"), []);
  const linkedin = useMemo(() => PROFILE.links.find((l) => l.id === "linkedin"), []);
  const selectedTradeoff =
    ARCHITECTURE_TRADEOFFS.find((item) => item.id === selectedTradeoffId) ??
    ARCHITECTURE_TRADEOFFS[0];

  const chapter1 = SCROLL_CHAPTERS[0];
  const chapter2 = SCROLL_CHAPTERS[1];
  const chapter3 = SCROLL_CHAPTERS[2];
  const chapter4 = SCROLL_CHAPTERS[3];

  const cooldownLabel =
    cooldownDisplaySec > 0
      ? `COOLDOWN ${formatCooldown(cooldownDisplaySec)}`
      : "IDLE · COOLDOWN 0s";

  if (!isPinnedMode) {
    const animateReveal = !prefersReducedMotion;
    return (
      <div id="top" className="border-b border-[var(--border-hairline)] bg-blueprint-grid">
        {/* Mobile / Reduced Motion Chapter 01: Identity & 5s Scan */}
        <section
          aria-labelledby="hero-heading"
          className="border-b border-[var(--border-hairline)] py-10 sm:py-14"
        >
          <RevealBlock enabled={animateReveal} className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6">
            <div className="space-y-4">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
                {chapter1?.eyebrow}
              </p>

              <div className="space-y-2">
                <h1
                  id="hero-heading"
                  className="font-display text-4xl font-bold tracking-tight leading-[0.98] text-[var(--text-primary)] sm:text-5xl"
                >
                  {chapter1?.heading}
                </h1>
                <p className="font-mono text-sm font-medium text-[var(--text-secondary)]">
                  {PROFILE.role}
                </p>
              </div>

              <p className="max-w-2xl text-sm leading-relaxed text-[var(--text-muted)]">
                {chapter1?.description}
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <a
                  href={PROFILE.cvPath}
                  download={PROFILE.cvDownloadName}
                  onClick={() => trackEvent("cv_download", "hero")}
                  className="inline-flex items-center gap-2 rounded-md bg-[var(--text-primary)] px-4 py-2 text-xs font-medium text-[var(--bg-canvas)] transition-opacity hover:opacity-90"
                >
                  <DownloadIcon className="h-3.5 w-3.5" />
                  <span>Download CV (PDF)</span>
                </a>

                {github ? (
                  <a
                    href={github.href}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => trackEvent("external_link", "github_hero")}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                  >
                    <GitHubIcon className="h-3.5 w-3.5" />
                    <span>GitHub</span>
                  </a>
                ) : null}

                {linkedin ? (
                  <a
                    href={linkedin.href}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => trackEvent("external_link", "linkedin_hero")}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                  >
                    <LinkedInIcon className="h-3.5 w-3.5" />
                    <span>LinkedIn</span>
                  </a>
                ) : null}

                {email ? (
                  <a
                    href={email.href}
                    onClick={() => trackEvent("external_link", "email_hero")}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                  >
                    <MailIcon className="h-3.5 w-3.5" />
                    <span>{email.displayValue}</span>
                  </a>
                ) : null}
              </div>
            </div>

            <Mi9tHardwareStage staticBeat={0} />

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 space-y-3">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                LIVE ACTUATION
              </p>
              <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                PING THE DESK.
              </h2>
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                Jump below to trigger the physical front camera motor on the Mi 9T in Pula and watch
                the real-time SSE actuation trace.
              </p>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <a
                  href="#ping"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--accent-amber)]/60 bg-[var(--accent-amber-soft)] px-4 py-2 font-mono text-xs font-medium text-[var(--accent-amber)] transition-colors hover:bg-[var(--accent-amber)]/20"
                >
                  <span>Trigger Camera Motor</span>
                  <span aria-hidden="true">-&gt;</span>
                </a>
                <span className="font-mono text-[10px] tabular-nums text-emerald-500">
                  Trace: {cooldownLabel}
                </span>
              </div>
            </div>
          </RevealBlock>
        </section>

        {/* Mobile / Reduced Motion Chapter 02: Live Hardware Telemetry */}
        <section
          id="telemetry-story"
          aria-labelledby="telemetry-story-heading"
          className="border-b border-[var(--border-hairline)] py-10 sm:py-14"
        >
          <RevealBlock enabled={animateReveal} className="mx-auto max-w-6xl space-y-6 px-4 sm:px-6">
            <div className="space-y-2 max-w-2xl">
              <p className="font-mono text-xs uppercase tracking-wider text-emerald-500">
                {chapter2?.eyebrow}
              </p>
              <h2
                id="telemetry-story-heading"
                className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl"
              >
                {chapter2?.heading}
              </h2>
              <p className="text-sm leading-relaxed text-[var(--text-muted)]">
                {chapter2?.description}
              </p>
            </div>

            <Mi9tHardwareStage staticBeat={1} />
          </RevealBlock>
        </section>

        {/* Mobile / Reduced Motion Chapter 03: Bare-Metal Architecture & Tradeoffs */}
        <section
          id="architecture"
          aria-labelledby="architecture-heading"
          className="border-b border-[var(--border-hairline)] py-10 sm:py-14 scroll-mt-[calc(var(--chrome-height,88px)+16px)]"
        >
          <RevealBlock enabled={animateReveal} className="mx-auto max-w-6xl space-y-6 px-4 sm:px-6">
            <div className="space-y-2 max-w-2xl">
              <p className="font-mono text-xs uppercase tracking-wider text-emerald-500">
                {chapter3?.eyebrow}
              </p>
              <h2
                id="architecture-heading"
                className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl"
              >
                {chapter3?.heading}
              </h2>
              <p className="text-sm leading-relaxed text-[var(--text-muted)]">
                {chapter3?.description}
              </p>
            </div>

            <Mi9tHardwareStage
              staticBeat={2}
              highlightedNodeId={selectedTradeoff?.relatedNodeId ?? null}
            />

            <TradeoffInspector
              selectedId={selectedTradeoffId}
              onSelect={setSelectedTradeoffId}
            />
          </RevealBlock>
        </section>

        {/* Mobile / Reduced Motion Chapter 04: Obsidian Hardware Climax & PingDeskCard */}
        <section
          aria-labelledby="ping-story-heading"
          className="stage-obsidian dark bg-[var(--bg-canvas)] bg-hairline-grid py-10 text-[var(--text-primary)] sm:py-14"
        >
          <RevealBlock enabled={animateReveal} className="mx-auto max-w-6xl space-y-6 px-4 sm:px-6">
            <div className="space-y-2 max-w-2xl">
              <p className="font-mono text-xs uppercase tracking-wider text-emerald-400">
                {chapter4?.eyebrow}
              </p>
              <h2
                id="ping-story-heading"
                className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl"
              >
                {chapter4?.heading}
              </h2>
              <p className="text-sm leading-relaxed text-[var(--text-muted)]">
                {chapter4?.description}
              </p>
            </div>

            <Mi9tHardwareStage staticBeat={3} />
            <PingDeskCard />
          </RevealBlock>
        </section>
      </div>
    );
  }

  return (
    <section
      id="top"
      ref={trackRef}
      aria-label="Bare-Metal Phone Cloud hardware narrative"
      className="relative h-[460vh] border-b border-[var(--border-hairline)]"
    >
      <div
        ref={viewportRef}
        style={INITIAL_VIEWPORT_STYLE}
        className={`sticky top-[var(--chrome-height,88px)] h-[calc(100svh-var(--chrome-height,88px))] min-h-[580px] overflow-hidden bg-blueprint-grid ${
          isClimax ? "stage-obsidian dark text-[var(--text-primary)]" : ""
        }`}
      >
        {/* Chapter 04 obsidian climax backdrop */}
        <div
          aria-hidden="true"
          style={{ opacity: "var(--climax, 0)" }}
          className="pointer-events-none absolute inset-0 bg-[#050608] bg-hairline-grid"
        />

        {/* Pinned Centerpiece Xiaomi Mi 9T Schematic */}
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <div
            style={{
              transform:
                "translate3d(calc(var(--chassis-tx, 0) * 1%), 0, 0) scale(var(--chassis-scale, 1))",
            }}
            className="mx-auto flex w-full max-w-6xl justify-center px-4 sm:px-6 lg:pr-24"
          >
            <Mi9tHardwareStage
              className="max-w-[330px]"
              highlightedNodeId={
                activeBeat === 2 ? (selectedTradeoff?.relatedNodeId ?? null) : null
              }
            />
          </div>
        </div>

        {/* Beat 01 (Chapter 01) — HOSTED ON THE HARDWARE. */}
        <div
          aria-hidden={activeBeat !== 0}
          style={{
            opacity: "var(--b0-o, 1)",
            transform: "translate3d(0, var(--b0-y, 0px), 0)",
          }}
          className={`absolute inset-0 z-20 ${
            activeBeat === 0
              ? "pointer-events-auto visible"
              : "pointer-events-none invisible"
          }`}
        >
          <div className="mx-auto grid h-full max-w-6xl grid-cols-12 items-center gap-6 px-4 py-6 sm:px-6 lg:pr-24">
            <div className="col-span-4 space-y-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
                {chapter1?.eyebrow}
              </p>

              <div className="space-y-2">
                <h1
                  id="hero-heading"
                  className="font-display text-4xl font-bold tracking-tight leading-[0.98] text-[var(--text-primary)] xl:text-[46px]"
                >
                  {chapter1?.heading}
                </h1>
                <p className="font-mono text-xs font-medium text-[var(--text-secondary)] xl:text-sm">
                  {PROFILE.role}
                </p>
              </div>

              <p className="text-xs leading-relaxed text-[var(--text-muted)] xl:text-[13px]">
                {chapter1?.description}
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href={PROFILE.cvPath}
                  download={PROFILE.cvDownloadName}
                  onClick={() => trackEvent("cv_download", "hero")}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--text-primary)] px-3.5 py-2 text-xs font-medium text-[var(--bg-canvas)] transition-opacity hover:opacity-90"
                >
                  <DownloadIcon className="h-3.5 w-3.5" />
                  <span>Download CV</span>
                </a>

                {github ? (
                  <a
                    href={github.href}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => trackEvent("external_link", "github_hero")}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                  >
                    <GitHubIcon className="h-3.5 w-3.5" />
                    <span>GitHub</span>
                  </a>
                ) : null}

                {linkedin ? (
                  <a
                    href={linkedin.href}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => trackEvent("external_link", "linkedin_hero")}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                  >
                    <LinkedInIcon className="h-3.5 w-3.5" />
                    <span>LinkedIn</span>
                  </a>
                ) : null}

                {email ? (
                  <a
                    href={email.href}
                    onClick={() => trackEvent("external_link", "email_hero")}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                  >
                    <MailIcon className="h-3.5 w-3.5" />
                    <span>Email</span>
                  </a>
                ) : null}
              </div>
            </div>

            <div className="col-span-4" aria-hidden="true" />

            {/* Reference-matched bottom-right Live Actuation signature card */}
            <div
              className={`col-span-4 self-end rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)]/95 p-5 space-y-3 transition-all ${
                consent === "undecided" ? "mb-20" : "mb-6"
              }`}
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                LIVE ACTUATION
              </p>
              <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                PING THE DESK.
              </h2>
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                Press below to jump to the physical front camera trigger. Watch the real-time SSE
                actuation trace stream live to your screen.
              </p>
              <button
                type="button"
                onClick={() => scrollToChapter(3)}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-amber)]/60 bg-[var(--accent-amber-soft)] px-4 py-2 font-mono text-xs font-medium text-[var(--accent-amber)] transition-colors hover:bg-[var(--accent-amber)]/20 cursor-pointer"
              >
                <span>Trigger Camera Motor</span>
                <span aria-hidden="true">-&gt;</span>
              </button>
              <div className="border-t border-[var(--border-hairline)] pt-2 font-mono text-[10px] tabular-nums text-emerald-500">
                Trace: {cooldownLabel}
              </div>
            </div>
          </div>
        </div>

        {/* Beat 02 (Chapter 02) — Live Hardware Telemetry */}
        <div
          aria-hidden={activeBeat !== 1}
          style={{
            opacity: "var(--b1-o, 0)",
            transform: "translate3d(0, var(--b1-y, 14px), 0)",
          }}
          className={`absolute inset-0 z-20 ${
            activeBeat === 1
              ? "pointer-events-auto visible"
              : "pointer-events-none invisible"
          }`}
        >
          <div className="mx-auto grid h-full max-w-6xl grid-cols-12 items-center gap-6 px-4 py-6 sm:px-6 lg:pr-24">
            <div className="col-span-7" aria-hidden="true" />

            <div className="col-span-5 space-y-5">
              <div className="space-y-2">
                <p className="font-mono text-xs uppercase tracking-wider text-emerald-500">
                  {chapter2?.eyebrow}
                </p>
                <h2 className="font-display text-3xl font-bold tracking-tight text-[var(--text-primary)] xl:text-4xl">
                  {chapter2?.heading}
                </h2>
                <p className="text-sm leading-relaxed text-[var(--text-muted)]">
                  {chapter2?.description}
                </p>
              </div>

              <dl className="grid grid-cols-3 gap-2.5 font-mono tabular-nums">
                <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3">
                  <dt className="text-[10px] uppercase text-[var(--text-muted)]">Battery</dt>
                  <dd className="mt-1 text-xs font-semibold text-[var(--text-primary)]">
                    {batteryPct !== null ? `${Math.round(batteryPct)}%` : "80% Cap"}
                  </dd>
                </div>
                <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3">
                  <dt className="text-[10px] uppercase text-[var(--text-muted)]">Thermal</dt>
                  <dd className="mt-1 text-xs font-semibold text-emerald-500">
                    {batteryTempC !== null ? `${batteryTempC.toFixed(1)}°C` : "2.5s SSE"}
                  </dd>
                </div>
                <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3">
                  <dt className="text-[10px] uppercase text-[var(--text-muted)]">Memory</dt>
                  <dd className="mt-1 text-xs font-semibold text-[var(--text-primary)]">
                    {memUsedPct !== null ? `${memUsedPct}%` : "6 GB RAM"}
                  </dd>
                </div>
                <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3">
                  <dt className="text-[10px] uppercase text-[var(--text-muted)]">Uptime</dt>
                  <dd className="mt-1 truncate text-xs font-semibold text-[var(--text-primary)]">
                    {uptimeSec !== null ? `${Math.floor(uptimeSec / 3600)}h+` : "runit"}
                  </dd>
                </div>
                <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3">
                  <dt className="text-[10px] uppercase text-[var(--text-muted)]">Ingress</dt>
                  <dd className="mt-1 text-xs font-semibold text-[var(--text-primary)]">
                    mi9t-pula
                  </dd>
                </div>
                <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3">
                  <dt className="text-[10px] uppercase text-[var(--text-muted)]">Desk Pings</dt>
                  <dd className="mt-1 text-xs font-semibold text-emerald-500">
                    {totalPings !== null ? totalPings : "—"}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>

        {/* Beat 03 (Chapter 03) — Zero-Port Architecture & 5 Tradeoffs */}
        <div
          id="architecture"
          aria-hidden={activeBeat !== 2}
          style={{
            opacity: "var(--b2-o, 0)",
            transform: "translate3d(0, var(--b2-y, 14px), 0)",
          }}
          className={`absolute inset-0 z-20 ${
            activeBeat === 2
              ? "pointer-events-auto visible"
              : "pointer-events-none invisible"
          }`}
        >
          <div className="mx-auto grid h-full max-w-6xl grid-cols-12 items-center gap-6 px-4 py-6 sm:px-6 lg:pr-24">
            <div className="col-span-6 space-y-4">
              <div className="space-y-1.5">
                <p className="font-mono text-xs uppercase tracking-wider text-emerald-500">
                  {chapter3?.eyebrow}
                </p>
                <h2 className="font-display text-3xl font-bold tracking-tight text-[var(--text-primary)] xl:text-4xl">
                  {chapter3?.heading}
                </h2>
                <p className="text-xs leading-relaxed text-[var(--text-muted)] xl:text-sm">
                  {chapter3?.description}
                </p>
              </div>

              <TradeoffInspector
                selectedId={selectedTradeoffId}
                onSelect={setSelectedTradeoffId}
              />
            </div>

            <div className="col-span-6" aria-hidden="true" />
          </div>
        </div>

        {/* Beat 04 (Chapter 04) — High-Contrast Obsidian Actuator Climax */}
        <div
          aria-hidden={activeBeat !== 3}
          style={{
            opacity: "var(--b3-o, 0)",
            transform: "translate3d(0, var(--b3-y, 14px), 0)",
          }}
          className={`stage-obsidian dark absolute inset-0 z-20 ${
            activeBeat === 3
              ? "pointer-events-auto visible"
              : "pointer-events-none invisible"
          }`}
        >
          <div className="mx-auto grid h-full max-w-6xl grid-cols-12 items-center gap-6 px-4 py-4 sm:px-6 lg:pr-24">
            <div className="col-span-6" aria-hidden="true" />

            <div className="col-span-6 max-h-full space-y-2 overflow-y-auto py-1 pr-1">
              <p className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
                {chapter4?.eyebrow}
              </p>
              <PingDeskCard />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
