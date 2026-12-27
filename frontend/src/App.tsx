import { Suspense, lazy, useEffect } from "react";
import { LeftHudPanel } from "./components/LeftHudPanel";
import { MatejOsShell } from "./components/MatejOsShell";
import { Mi9tChassis } from "./components/Mi9tChassis";
import { PrintDossier } from "./components/PrintDossier";
import { PrivacyModal } from "./components/PrivacyModal";
import { WorkstationTopBar } from "./components/WorkstationTopBar";
import { acquireTelemetryStream } from "./services/telemetryStream";
import { useConsentStore } from "./stores/useConsentStore";
import { useOsStore } from "./stores/useOsStore";

const AdminDashboard = lazy(() => import("./components/AdminDashboard"));
const ReceiptView = lazy(() =>
  import("./components/ReceiptView").then((m) => ({
    default: m.ReceiptView,
  })),
);
const DesktopWideReader = lazy(() =>
  import("./components/DesktopWideReader").then((m) => ({
    default: m.DesktopWideReader,
  })),
);
const WireXrayDrawer = lazy(() =>
  import("./components/WireXrayDrawer").then((m) => ({
    default: m.WireXrayDrawer,
  })),
);
const CommandPalette = lazy(() =>
  import("./components/CommandPalette").then((m) => ({
    default: m.CommandPalette,
  })),
);

function isAdminPath(): boolean {
  if (typeof window === "undefined") return false;
  const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
  return pathname === "/admin";
}

function getReceiptPingIdFromPath(): string | null {
  if (typeof window === "undefined") return null;
  const match = window.location.pathname.match(/^\/r\/([a-z0-9_-]{6,32})\/?$/i);
  return match?.[1] ?? null;
}

export function App() {
  const isAdminRoute = isAdminPath();
  const receiptPingId = getReceiptPingIdFromPath();
  const syncReplayFromStoredConsent = useConsentStore(
    (s) => s.syncReplayFromStoredConsent,
  );
  const syncFromHash = useOsStore((s) => s.syncFromHash);
  const wideReaderOpen = useOsStore((s) => s.wideReaderOpen);
  const wireXrayOpen = useOsStore((s) => s.wireXrayOpen);
  const commandPaletteOpen = useOsStore((s) => s.commandPaletteOpen);
  const toggleCommandPalette = useOsStore((s) => s.toggleCommandPalette);
  const toggleWireXray = useOsStore((s) => s.toggleWireXray);

  useEffect(() => {
    if (isAdminRoute || receiptPingId) return;
    syncReplayFromStoredConsent();
    const releaseStream = acquireTelemetryStream();

    const onHistoryChange = () => {
      syncFromHash();
    };
    const onGlobalKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key.toLowerCase() === "k") {
        event.preventDefault();
        toggleCommandPalette();
      } else if (mod && event.shiftKey && event.key.toLowerCase() === "x") {
        event.preventDefault();
        toggleWireXray();
      }
    };
    window.addEventListener("hashchange", onHistoryChange);
    window.addEventListener("popstate", onHistoryChange);
    window.addEventListener("keydown", onGlobalKeyDown);

    return () => {
      window.removeEventListener("hashchange", onHistoryChange);
      window.removeEventListener("popstate", onHistoryChange);
      window.removeEventListener("keydown", onGlobalKeyDown);
      releaseStream();
    };
  }, [isAdminRoute, receiptPingId, syncFromHash, syncReplayFromStoredConsent, toggleCommandPalette, toggleWireXray]);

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

  if (receiptPingId) {
    return (
      <Suspense
        fallback={
          <div className="h-full bg-[var(--bg-canvas)] p-8 font-mono text-xs text-[var(--text-muted)]">
            Loading Ed25519 receipt…
          </div>
        }
      >
        <ReceiptView pingId={receiptPingId} />
      </Suspense>
    );
  }

  return (
    <>
      <div className="bg-blueprint-grid flex h-full w-full flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)] print:hidden">
        <WorkstationTopBar />

        <main
          className={`flex-1 min-h-0 w-full overflow-hidden lg:grid lg:items-center lg:justify-center lg:gap-12 lg:px-10 ${
            wideReaderOpen
              ? "lg:grid-cols-[minmax(480px,620px)_auto]"
              : "lg:grid-cols-[minmax(360px,460px)_auto]"
          }`}
        >
          {wideReaderOpen ? (
            <Suspense
              fallback={
                <div className="hidden lg:flex h-[680px] w-full max-w-[620px] items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] font-mono text-xs text-[var(--text-muted)]">
                  Loading Wide Reader…
                </div>
              }
            >
              <DesktopWideReader />
            </Suspense>
          ) : (
            <LeftHudPanel />
          )}

          <Mi9tChassis>
            <MatejOsShell />
          </Mi9tChassis>
        </main>

        <PrivacyModal />

        {wireXrayOpen ? (
          <Suspense fallback={null}>
            <WireXrayDrawer />
          </Suspense>
        ) : null}

        {commandPaletteOpen ? (
          <Suspense fallback={null}>
            <CommandPalette />
          </Suspense>
        ) : null}
      </div>

      <PrintDossier />
    </>
  );
}

export default App;
