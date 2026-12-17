import { Suspense, lazy, useEffect, useRef } from "react";
import { ConsentBanner } from "./components/ConsentBanner";
import { ExperienceSection } from "./components/ExperienceSection";
import { Footer } from "./components/Footer";
import { GlobalScrollHud } from "./components/GlobalScrollHud";
import { Header } from "./components/Header";
import { PrivacyModal } from "./components/PrivacyModal";
import { ProjectsSection } from "./components/ProjectsSection";
import { ScrollytellingStage } from "./components/ScrollytellingStage";
import { TelemetryBar } from "./components/TelemetryBar";
import { useScrollMilestones } from "./lib/analytics";
import { useViewportModeSync } from "./lib/useViewportMode";
import { acquireTelemetryStream } from "./services/telemetryStream";
import { useConsentStore } from "./stores/useConsentStore";
import { useStageStore } from "./stores/useStageStore";

const AdminDashboard = lazy(() => import("./components/AdminDashboard"));

function isAdminPath(): boolean {
  if (typeof window === "undefined") return false;
  const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
  return pathname === "/admin";
}

export function App() {
  const isAdminRoute = isAdminPath();
  const chromeRef = useRef<HTMLDivElement>(null);
  const footerSentinelRef = useRef<HTMLDivElement>(null);
  const isClimax = useStageStore((s) => s.isClimax);
  const setHudVisible = useStageStore((s) => s.setHudVisible);
  const syncReplayFromStoredConsent = useConsentStore(
    (s) => s.syncReplayFromStoredConsent,
  );

  useViewportModeSync();
  useScrollMilestones(!isAdminRoute);

  useEffect(() => {
    if (isAdminRoute) return;
    syncReplayFromStoredConsent();
    return acquireTelemetryStream();
  }, [isAdminRoute, syncReplayFromStoredConsent]);

  useEffect(() => {
    if (isAdminRoute) return;
    const chromeEl = chromeRef.current;
    if (!chromeEl || typeof document === "undefined") return;

    const updateHeight = () => {
      const height = Math.ceil(chromeEl.getBoundingClientRect().height);
      if (height > 0) {
        document.documentElement.style.setProperty("--chrome-height", `${height}px`);
      }
    };

    updateHeight();

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateHeight);
    observer.observe(chromeEl);
    return () => observer.disconnect();
  }, [isAdminRoute]);

  useEffect(() => {
    if (isAdminRoute) return;
    const sentinel = footerSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") {
      setHudVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const footerVisible = entries.some((entry) => entry.isIntersecting);
        setHudVisible(!footerVisible);
      },
      { threshold: 0.1 },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [isAdminRoute, setHudVisible]);

  if (isAdminRoute) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-[var(--bg-canvas)] p-8 font-mono text-xs text-[var(--text-muted)]">
            Loading admin console…
          </div>
        }
      >
        <AdminDashboard />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] pb-16">
      <div
        ref={chromeRef}
        className={`sticky top-0 z-50 transition-colors duration-300 ${
          isClimax ? "stage-obsidian dark" : ""
        }`}
      >
        <TelemetryBar />
        <Header />
      </div>
      <main>
        <ScrollytellingStage />
        <ProjectsSection />
        <ExperienceSection />
      </main>
      <GlobalScrollHud />
      <div ref={footerSentinelRef}>
        <Footer />
      </div>
      <ConsentBanner />
      <PrivacyModal />
    </div>
  );
}

export default App;
