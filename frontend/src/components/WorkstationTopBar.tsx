import { PROFILE } from "../data/profile";
import { trackEvent } from "../lib/analytics";
import { useOsStore } from "../stores/useOsStore";
import { useTelemetryStore } from "../stores/useTelemetryStore";
import { DownloadIcon } from "./Icons";

export function WorkstationTopBar() {
  const status = useTelemetryStore((s) => s.status);
  const failoverMode = useTelemetryStore((s) => s.failoverMode);
  const openApp = useOsStore((s) => s.openApp);

  const statusText = failoverMode
    ? "EDGE FAILOVER · MI 9T OFFLINE"
    : status === "live"
      ? "LIVE SSE TELEMETRY"
      : status === "offline"
        ? "SSE OFFLINE"
        : status === "reconnecting"
          ? "SSE RECONNECTING"
          : "SSE CONNECTING";

  const dotClass = failoverMode
    ? "bg-amber-500"
    : status === "live"
      ? "bg-emerald-500 animate-pulse"
      : status === "offline"
        ? "bg-rose-500"
        : "bg-amber-500 animate-pulse";

  const textClass = failoverMode
    ? "text-amber-400"
    : status === "live"
      ? "text-emerald-400"
      : status === "offline"
        ? "text-rose-400"
        : "text-amber-400";

  return (
    <header className="hidden lg:flex h-[52px] shrink-0 items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/90 px-6 backdrop-blur-sm">
      <div className="min-w-0">
        <div className="flex items-center gap-2 font-mono text-xs tracking-wider">
          <span className="font-semibold text-[var(--text-primary)]">MATEJ ŽGELA</span>
          <span className="text-[var(--text-muted)]">//</span>
          <span className="text-[var(--text-muted)]">PHONE CLOUD</span>
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] tracking-widest">
          <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
          <span className={textClass}>{statusText}</span>
        </div>
      </div>

      <div className="font-mono text-[11px] tracking-[0.14em] text-[var(--text-muted)]">
        <span className="font-semibold text-[var(--text-primary)]">MatejOS v1.0</span>
        <span className="mx-2 text-white/20">//</span>
        <span>VIRTUAL PHONE OS PORTFOLIO</span>
      </div>

      <div className="flex items-center gap-3">
        <a
          href={PROFILE.cvPath}
          download={PROFILE.cvDownloadName}
          onClick={() => trackEvent("cv_download", "topbar")}
          className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-mono text-xs text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
        >
          <DownloadIcon className="h-3.5 w-3.5" />
          <span>Download CV</span>
        </a>
        <button
          type="button"
          onClick={() => openApp("actuator")}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-amber-500/45 bg-amber-500/10 px-4 py-1.5 font-mono text-xs font-medium text-amber-300 transition-colors hover:border-amber-400 hover:bg-amber-500/20"
        >
          <span>Ping Matej&apos;s Desk</span>
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </header>
  );
}
