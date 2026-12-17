import { Suspense, lazy, useEffect } from "react";
import { ArchitectureSection } from "./components/ArchitectureSection";
import { ConsentBanner } from "./components/ConsentBanner";
import { ExperienceSection } from "./components/ExperienceSection";
import { Footer } from "./components/Footer";
import { Header } from "./components/Header";
import { HeroSection } from "./components/HeroSection";
import { PrivacyModal } from "./components/PrivacyModal";
import { ProjectsSection } from "./components/ProjectsSection";
import { TelemetryBar } from "./components/TelemetryBar";
import { useScrollMilestones } from "./lib/analytics";
import { acquireTelemetryStream } from "./services/telemetryStream";
import { useConsentStore } from "./stores/useConsentStore";

const AdminDashboard = lazy(() => import("./components/AdminDashboard"));

function isAdminPath(): boolean {
  if (typeof window === "undefined") return false;
  const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
  return pathname === "/admin";
}

export function App() {
  const isAdminRoute = isAdminPath();
  const syncReplayFromStoredConsent = useConsentStore(
    (s) => s.syncReplayFromStoredConsent,
  );

  useScrollMilestones(!isAdminRoute);

  useEffect(() => {
    if (isAdminRoute) return;
    syncReplayFromStoredConsent();
    return acquireTelemetryStream();
  }, [isAdminRoute, syncReplayFromStoredConsent]);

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
      <TelemetryBar />
      <Header />
      <main>
        <HeroSection />
        <ArchitectureSection />
        <ProjectsSection />
        <ExperienceSection />
      </main>
      <Footer />
      <ConsentBanner />
      <PrivacyModal />
    </div>
  );
}

export default App;
