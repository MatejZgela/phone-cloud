import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { formatBatteryPct } from "../lib/format";
import { useConsentStore } from "../stores/useConsentStore";
import { OS_SCREEN_META, useOsStore, type OsScreen } from "../stores/useOsStore";
import { useTelemetryStore } from "../stores/useTelemetryStore";
import { ConsentBanner } from "./ConsentBanner";
import { ArrowLeftIcon, ExpandIcon, SearchIcon, WifiIcon } from "./Icons";
import { TelegramAckNotification } from "./TelegramAckNotification";
import { HomeScreen } from "./os/HomeScreen";

const loadAboutScreen = () =>
  import("./os/AboutScreen").then((m) => ({ default: m.AboutScreen }));
const loadActuatorScreen = () =>
  import("./os/ActuatorScreen").then((m) => ({ default: m.ActuatorScreen }));
const loadArchitectureScreen = () =>
  import("./os/ArchitectureScreen").then((m) => ({ default: m.ArchitectureScreen }));
const loadCaseStudiesScreen = () =>
  import("./os/CaseStudiesScreen").then((m) => ({ default: m.CaseStudiesScreen }));
const loadExperienceScreen = () =>
  import("./os/ExperienceScreen").then((m) => ({ default: m.ExperienceScreen }));
const loadPrivacyScreen = () =>
  import("./os/PrivacyScreen").then((m) => ({ default: m.PrivacyScreen }));
const loadTelemetryScreen = () =>
  import("./os/TelemetryScreen").then((m) => ({ default: m.TelemetryScreen }));

const AboutScreen = lazy(loadAboutScreen);
const ActuatorScreen = lazy(loadActuatorScreen);
const ArchitectureScreen = lazy(loadArchitectureScreen);
const CaseStudiesScreen = lazy(loadCaseStudiesScreen);
const ExperienceScreen = lazy(loadExperienceScreen);
const PrivacyScreen = lazy(loadPrivacyScreen);
const TelemetryScreen = lazy(loadTelemetryScreen);

const PREFETCH_MAP: Partial<Record<OsScreen, () => Promise<unknown>>> = {
  about: loadAboutScreen,
  actuator: loadActuatorScreen,
  architecture: loadArchitectureScreen,
  projects: loadCaseStudiesScreen,
  experience: loadExperienceScreen,
  privacy: loadPrivacyScreen,
  telemetry: loadTelemetryScreen,
};

function prefetchScreen(screen: OsScreen): void {
  const loader = PREFETCH_MAP[screen];
  if (loader) {
    void loader();
  }
}

function getPulaClock(): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Zagreb",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(11, 16);
  }
}

function renderActiveScreen(screen: OsScreen) {
  switch (screen) {
    case "home":
      return <HomeScreen onPrefetchScreen={prefetchScreen} />;
    case "about":
      return <AboutScreen />;
    case "telemetry":
      return <TelemetryScreen />;
    case "architecture":
      return <ArchitectureScreen />;
    case "actuator":
      return <ActuatorScreen />;
    case "projects":
      return <CaseStudiesScreen />;
    case "experience":
      return <ExperienceScreen />;
    case "privacy":
      return <PrivacyScreen />;
  }
}

export function MatejOsShell() {
  const currentScreen = useOsStore((s) => s.currentScreen);
  const history = useOsStore((s) => s.history);
  const transitionDir = useOsStore((s) => s.transitionDir);
  const wideReaderOpen = useOsStore((s) => s.wideReaderOpen);
  const goBack = useOsStore((s) => s.goBack);
  const goHome = useOsStore((s) => s.goHome);
  const openApp = useOsStore((s) => s.openApp);
  const toggleWideReader = useOsStore((s) => s.toggleWideReader);
  const toggleCommandPalette = useOsStore((s) => s.toggleCommandPalette);
  const privacyModalOpen = useConsentStore((s) => s.privacyModalOpen);
  const commandPaletteOpen = useOsStore((s) => s.commandPaletteOpen);
  const wireXrayOpen = useOsStore((s) => s.wireXrayOpen);
  const status = useTelemetryStore((s) => s.status);
  const failoverMode = useTelemetryStore((s) => s.failoverMode);
  const batteryPct = useTelemetryStore((s) => s.data?.batteryPct ?? null);
  const powerMode = useTelemetryStore((s) => s.powerMode);

  const [clock, setClock] = useState<string>(getPulaClock);
  const [scrollPct, setScrollPct] = useState(0);
  const touchStartYRef = useRef<number | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setClock(getPulaClock());
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setScrollPct(0);
  }, [currentScreen]);

  useEffect(() => {
    const container = viewportRef.current;
    if (!container) return;

    const handleScroll = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const maxScroll = target.scrollHeight - target.clientHeight;
      if (maxScroll <= 4) {
        setScrollPct(0);
      } else {
        setScrollPct(Math.min(100, Math.max(0, (target.scrollTop / maxScroll) * 100)));
      }
    };

    container.addEventListener("scroll", handleScroll, true);
    return () => container.removeEventListener("scroll", handleScroll, true);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (privacyModalOpen || commandPaletteOpen || wireXrayOpen || currentScreen === "home") {
        return;
      }
      const activeTag = document.activeElement?.tagName;
      if (activeTag === "INPUT" || activeTag === "TEXTAREA") return;
      goBack();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [commandPaletteOpen, currentScreen, goBack, privacyModalOpen, wireXrayOpen]);

  const sseBadge = failoverMode
    ? {
        label: "FAILOVER",
        dotClass: "bg-amber-500",
        textClass: "text-amber-400",
      }
    : status === "live"
      ? {
          label: "LIVE",
          dotClass: "bg-emerald-500 animate-pulse",
          textClass: "text-emerald-400",
        }
      : status === "snapshot"
        ? {
            label: "SNAPSHOT",
            dotClass: "bg-amber-400",
            textClass: "text-amber-300",
          }
        : status === "offline"
          ? {
              label: "OFFLINE",
              dotClass: "bg-rose-500",
              textClass: "text-rose-400",
            }
          : {
              label: status === "reconnecting" ? "RECONNECT" : "SYNCING",
              dotClass: "bg-amber-500 animate-pulse",
              textClass: "text-amber-400",
            };

  const screenMeta = OS_SCREEN_META[currentScreen];
  const prevEntry = history[history.length - 1];
  const backLabel =
    !prevEntry || prevEntry.screen === "home" ? "Back to Home" : "Back";

  return (
    <div
      data-testid="matej-os-shell"
      data-screen={currentScreen}
      className="relative flex h-full w-full flex-col overflow-hidden bg-[var(--bg-screen)] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-[var(--text-primary)] lg:pt-0 lg:pb-0"
    >
      {/* Persistent Phone Status Bar */}
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 px-3 font-mono text-[10px] tabular-nums">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[var(--text-primary)]">{clock}</span>
          <span className="text-[var(--text-muted)]">Pula, HR</span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className="inline-flex items-center gap-1"
            title="Connected to live 2.5s telemetry stream from Pula"
          >
            <span className={`h-1.5 w-1.5 rounded-full ${sseBadge.dotClass}`} />
            <span className={`font-semibold ${sseBadge.textClass}`}>{sseBadge.label}</span>
          </span>
          {powerMode === "ups" && !failoverMode ? (
            <button
              type="button"
              onClick={() => openApp("telemetry")}
              title="AC power lost in Pula — running on battery"
              aria-label={
                batteryPct !== null
                  ? `AC power lost, running on battery at ${formatBatteryPct(batteryPct)}. Open Telemetry.`
                  : "AC power lost, running on battery. Open Telemetry."
              }
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-amber-500/45 bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-300 transition-colors hover:bg-amber-500/25"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
              <span>
                {batteryPct !== null ? `ON BAT ${formatBatteryPct(batteryPct)}` : "ON BAT"}
              </span>
            </button>
          ) : (
            <span
              title="Battery charging capped at 80% for 24/7 Li-ion health"
              className={
                batteryPct !== null ? "text-[var(--text-secondary)]" : "text-[var(--text-muted)]"
              }
            >
              {batteryPct !== null ? `${formatBatteryPct(batteryPct)} [CAP]` : "N/A"}
            </span>
          )}
          <button
            type="button"
            onClick={toggleCommandPalette}
            aria-label="Open command palette"
            className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] lg:hidden"
          >
            <SearchIcon className="h-3 w-3" />
          </button>
          <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
            <WifiIcon className="h-3 w-3" />
          </span>
        </div>
      </div>

      {/* In-Phone Heads-Up Notification Tray (Telegram replies) */}
      <div className="pointer-events-none absolute inset-x-2.5 top-9 z-40 flex flex-col gap-2">
        <TelegramAckNotification />
      </div>

      {/* Bottom-Docked Consent Banner (leaves identity header unobstructed on first visit) */}
      <div className="pointer-events-none absolute inset-x-2.5 bottom-8 z-40 flex flex-col gap-2">
        <ConsentBanner />
      </div>

      {/* Persistent App Top Navigation Bar (inside non-Home apps) */}
      {currentScreen !== "home" ? (
        <div className="relative flex min-h-[44px] shrink-0 items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-card)]/90 px-2">
          <button
            type="button"
            onClick={goBack}
            className="inline-flex min-h-[40px] min-w-[48px] cursor-pointer items-center gap-1.5 rounded-md px-2 font-mono text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-white/5 hover:text-[var(--text-primary)]"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            <span>{backLabel}</span>
          </button>

          <div className="flex items-center gap-2 pr-1 font-mono text-[11px] tracking-wider">
            {screenMeta.expandable ? (
              <button
                type="button"
                onClick={toggleWideReader}
                aria-pressed={wideReaderOpen}
                className={`hidden lg:inline-flex cursor-pointer items-center gap-1 rounded border px-1.5 py-0.5 text-[9.5px] transition-colors ${
                  wideReaderOpen
                    ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                    : "border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-muted)] hover:border-white/25 hover:text-[var(--text-primary)]"
                }`}
              >
                <ExpandIcon className="h-2.5 w-2.5" />
                <span>{wideReaderOpen ? "Wide" : "Expand"}</span>
              </button>
            ) : null}
            <h1 className="font-semibold text-[var(--text-primary)] lg:hidden">
              {screenMeta.title}
            </h1>
            <span className="hidden font-semibold text-[var(--text-primary)] lg:inline">
              {screenMeta.title}
            </span>
          </div>

          {/* Subtle 2px industrial scroll-progress hairline */}
          {scrollPct > 0 ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-white/5"
            >
              <div
                className="h-full bg-emerald-500/75 transition-[width] duration-75"
                style={{ width: `${scrollPct}%` }}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Active App Viewport */}
      <div ref={viewportRef} className="relative flex-1 min-h-0 overflow-hidden">
        <div
          key={currentScreen}
          className={`${
            transitionDir === "back" ? "os-screen-enter-back" : "os-screen-enter"
          } h-full w-full overflow-hidden`}
        >
          <Suspense
            fallback={
              <div className="flex h-full w-full items-center justify-center font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Loading module…
              </div>
            }
          >
            {renderActiveScreen(currentScreen)}
          </Suspense>
        </div>
      </div>

      {/* Persistent Bottom Android Gesture Navigation Pill */}
      <div
        onTouchStart={(e) => {
          touchStartYRef.current = e.touches[0]?.clientY ?? null;
        }}
        onTouchEnd={(e) => {
          const startY = touchStartYRef.current;
          const endY = e.changedTouches[0]?.clientY ?? null;
          touchStartYRef.current = null;
          if (startY !== null && endY !== null && startY - endY > 24) {
            goHome();
          }
        }}
        className="flex h-7 shrink-0 items-center justify-center border-t border-white/[0.04] bg-[var(--bg-canvas)]/70"
      >
        <button
          type="button"
          onClick={goHome}
          aria-label="Return to MatejOS Home"
          className="flex h-7 w-36 cursor-pointer items-center justify-center rounded-full"
        >
          <span
            aria-hidden="true"
            className={`h-1 w-24 rounded-full transition-colors ${
              currentScreen === "home"
                ? "bg-white/20"
                : "bg-white/35 hover:bg-emerald-400/80"
            }`}
          />
        </button>
      </div>
    </div>
  );
}
