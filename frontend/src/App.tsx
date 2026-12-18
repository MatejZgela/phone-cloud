import { Suspense, lazy, useEffect } from "react";
import { ConsentBanner } from "./components/ConsentBanner";
import { LeftHudPanel } from "./components/LeftHudPanel";
import { MatejOsShell } from "./components/MatejOsShell";
import { Mi9tChassis } from "./components/Mi9tChassis";
import { PrivacyModal } from "./components/PrivacyModal";
import { WorkstationTopBar } from "./components/WorkstationTopBar";
import { acquireTelemetryStream } from "./services/telemetryStream";
import { useConsentStore } from "./stores/useConsentStore";
import { useOsStore } from "./stores/useOsStore";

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
  const syncFromHash = useOsStore((s) => s.syncFromHash);

  useEffect(() => {
    if (isAdminRoute) return;
    syncReplayFromStoredConsent();
    const releaseStream = acquireTelemetryStream();

    const onHashChange = () => {
      syncFromHash();
    };
    window.addEventListener("hashchange", onHashChange);

    return () => {
      window.removeEventListener("hashchange", onHashChange);
      releaseStream();
    };
  }, [isAdminRoute, syncFromHash, syncReplayFromStoredConsent]);

  if (isAdminRoute) {
    return (
      <Suspense
        fallback={
          <div className="h-full bg-[var(--bg-canvas)] p-8 font-mono text-xs text-[var(--text-muted)]">
            Loading admin console…
          </div>
        }
      >
        <AdminDashboard />
      </Suspense>
    );
  }

  return (
    <div className="bg-blueprint-grid flex h-full w-full flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <WorkstationTopBar />

      <main className="flex-1 min-h-0 w-full overflow-hidden lg:grid lg:grid-cols-[minmax(360px,460px)_auto] lg:items-center lg:justify-center lg:gap-14 lg:px-10">
        <LeftHudPanel />
        <Mi9tChassis>
          <MatejOsShell />
        </Mi9tChassis>
      </main>

      <ConsentBanner />
      <PrivacyModal />
    </div>
  );
}

export default App;
