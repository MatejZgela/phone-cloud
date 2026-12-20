import { useEffect, useRef, useState } from "react";
import { formatBatteryPct } from "../lib/format";
import { useConsentStore } from "../stores/useConsentStore";
import { OS_SCREEN_META, useOsStore } from "../stores/useOsStore";
import { useTelemetryStore } from "../stores/useTelemetryStore";
import { ArrowLeftIcon, WifiIcon } from "./Icons";
import { AboutScreen } from "./os/AboutScreen";
import { ActuatorScreen } from "./os/ActuatorScreen";
import { ArchitectureScreen } from "./os/ArchitectureScreen";
import { CaseStudiesScreen } from "./os/CaseStudiesScreen";
import { ExperienceScreen } from "./os/ExperienceScreen";
import { HomeScreen } from "./os/HomeScreen";
import { PrivacyScreen } from "./os/PrivacyScreen";
import { TelemetryScreen } from "./os/TelemetryScreen";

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

function renderActiveScreen(screen: ReturnType<typeof useOsStore.getState>["currentScreen"]) {
  switch (screen) {
    case "home":
      return <HomeScreen />;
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
  const goHome = useOsStore((s) => s.goHome);
  const privacyModalOpen = useConsentStore((s) => s.privacyModalOpen);
  const status = useTelemetryStore((s) => s.status);
  const failoverMode = useTelemetryStore((s) => s.failoverMode);
  const batteryPct = useTelemetryStore((s) => s.data?.batteryPct ?? null);

  const [clock, setClock] = useState<string>(getPulaClock);
  const touchStartYRef = useRef<number | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setClock(getPulaClock());
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (privacyModalOpen || currentScreen === "home") return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag === "INPUT" || activeTag === "TEXTAREA") return;
      goHome();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentScreen, goHome, privacyModalOpen]);

  const sseBadge = failoverMode
    ? {
        label: "FAILOVER",
        dotClass: "bg-amber-500",
        textClass: "text-amber-400",
      }
    : status === "live"
      ? {
          label: "SSE LIVE",
          dotClass: "bg-emerald-500 animate-pulse",
          textClass: "text-emerald-400",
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

  return (
    <div
      data-testid="matej-os-shell"
      data-screen={currentScreen}
      className="flex h-full w-full flex-col overflow-hidden bg-[var(--bg-screen)] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-[var(--text-primary)] lg:pt-0 lg:pb-0"
    >
      {/* Persistent Phone Status Bar */}
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 px-3.5 font-mono text-[10px] tabular-nums">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[var(--text-primary)]">{clock}</span>
          <span className="text-[var(--text-muted)]">Pula, HR</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1">
            <span className={`h-1.5 w-1.5 rounded-full ${sseBadge.dotClass}`} />
            <span className={`font-semibold ${sseBadge.textClass}`}>{sseBadge.label}</span>
          </span>
          <span className="text-[var(--text-secondary)]">
            {batteryPct !== null ? `${formatBatteryPct(batteryPct)} [CAP]` : "80% [CAP]"}
          </span>
          <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
            <WifiIcon className="h-3 w-3" />
          </span>
        </div>
      </div>

      {/* Persistent App Top Navigation Bar (inside non-Home apps) */}
      {currentScreen !== "home" ? (
        <div className="flex min-h-[44px] shrink-0 items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-card)]/90 px-2.5">
          <button
            type="button"
            onClick={goHome}
            className="inline-flex min-h-[40px] min-w-[48px] cursor-pointer items-center gap-1.5 rounded-md px-2 font-mono text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-white/5 hover:text-[var(--text-primary)]"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </button>

          <div className="pr-1.5 font-mono text-[11px] tracking-wider">
            <span className="font-semibold text-[var(--text-primary)]">
              {screenMeta.title}
            </span>
          </div>
        </div>
      ) : null}

      {/* Active App Viewport */}
      <div className="relative flex-1 min-h-0 overflow-hidden">
        <div key={currentScreen} className="os-screen-enter h-full w-full overflow-hidden">
          {renderActiveScreen(currentScreen)}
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
