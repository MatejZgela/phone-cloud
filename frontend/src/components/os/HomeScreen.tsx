import { BOOKING_URL, MAILTO_INTRO_URL, PROFILE } from "../../data/profile";
import { PROJECTS } from "../../data/projects";
import { trackEvent } from "../../lib/analytics";
import {
  formatBatteryPct,
  formatBatteryTemp,
  formatCooldown,
  formatUptime,
} from "../../lib/format";
import { getRoleLensMeta } from "../../lib/roleLens";
import { useConsentStore } from "../../stores/useConsentStore";
import { useOsStore, type OsScreen } from "../../stores/useOsStore";
import { useTelemetryStore } from "../../stores/useTelemetryStore";
import {
  ArchitectureIcon,
  BriefcaseIcon,
  CameraIcon,
  DownloadIcon,
  FolderStackIcon,
  GitHubIcon,
  LinkedInIcon,
  MailIcon,
  ShieldLockIcon,
} from "../Icons";

function buildMiniSparkline(values: readonly number[]): {
  linePath: string;
  areaPath: string;
} {
  if (values.length < 2) {
    return { linePath: "", areaPath: "" };
  }
  const width = 260;
  const height = 42;
  const maxVal = Math.max(0.6, ...values);

  const coords = values.map((val, idx) => {
    const x = (idx / Math.max(1, values.length - 1)) * width;
    const norm = Math.min(1, Math.max(0, val / maxVal));
    const y = height - 5 - norm * (height - 10);
    return { x, y };
  });

  const linePath = coords
    .map((pt, idx) => `${idx === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(" ");
  const first = coords[0];
  const last = coords[coords.length - 1];
  const areaPath =
    first && last
      ? `${linePath} L${last.x.toFixed(1)},${height} L${first.x.toFixed(1)},${height} Z`
      : "";

  return { linePath, areaPath };
}

interface HomeScreenProps {
  readonly onPrefetchScreen?: (screen: OsScreen) => void;
}

export function HomeScreen({ onPrefetchScreen }: HomeScreenProps) {
  const openApp = useOsStore((s) => s.openApp);
  const roleLens = useOsStore((s) => s.roleLens);
  const lensMeta = getRoleLensMeta(roleLens);
  const consent = useConsentStore((s) => s.consent);

  const status = useTelemetryStore((s) => s.status);
  const failoverMode = useTelemetryStore((s) => s.failoverMode);
  const powerMode = useTelemetryStore((s) => s.powerMode);
  const data = useTelemetryStore((s) => s.data);
  const loadHistory = useTelemetryStore((s) => s.loadHistory);
  const cooldownDisplaySec = useTelemetryStore((s) => s.cooldownDisplaySec);
  const ipPingsRemaining = useTelemetryStore((s) => s.ipPingsRemaining);
  const ipRateLimitMessage = useTelemetryStore((s) => s.ipRateLimitMessage);
  const ipRateLimitResetSec = useTelemetryStore((s) => s.ipRateLimitResetSec);
  const hardwareCameraPhase = useTelemetryStore((s) => s.hardwareCameraPhase);

  const { linePath, areaPath } = buildMiniSparkline(loadHistory);

  const batteryTemp = data ? formatBatteryTemp(data.batteryTempC) : "—";
  const ramText = data
    ? typeof data.memTotalGb === "number" && data.memTotalGb > 0
      ? `${((data.memUsedPct / 100) * data.memTotalGb).toFixed(2)} / ${data.memTotalGb} GB`
      : `${data.memUsedPct}% RAM`
    : "—";
  const uptimeText = data ? formatUptime(data.uptimeSec) : "—";
  const batteryText =
    data && data.batteryPct !== null
      ? `${formatBatteryPct(data.batteryPct)} ${powerMode === "ups" ? "BAT" : "CAP"}`
      : "N/A";

  const liveBadgeText = failoverMode
    ? "FAILOVER"
    : status === "live"
      ? "LIVE"
      : status === "snapshot"
        ? "SNAP"
        : status === "offline"
          ? "OFFLINE"
          : "SYNC";
  const liveBadgeDot = failoverMode
    ? "bg-amber-500"
    : status === "live"
      ? "bg-emerald-500 animate-pulse"
      : status === "snapshot"
        ? "bg-amber-400"
        : status === "offline"
          ? "bg-rose-500"
          : "bg-amber-500";
  const liveBadgeColor = failoverMode
    ? "text-amber-400"
    : status === "live"
      ? "text-emerald-400"
      : status === "snapshot"
        ? "text-amber-300"
        : status === "offline"
          ? "text-rose-400"
          : "text-amber-400";

  const isCameraMoving =
    !failoverMode &&
    (hardwareCameraPhase === "intent_sent" || hardwareCameraPhase === "motor_up");
  const isIpLimited =
    !failoverMode && (ipRateLimitMessage !== null || ipPingsRemaining === 0);
  const actuatorTag = failoverMode
    ? "[PAUSED]"
    : isCameraMoving
      ? "[LIVE]"
      : cooldownDisplaySec > 0
        ? `[${formatCooldown(cooldownDisplaySec)}]`
        : isIpLimited
          ? ipRateLimitResetSec > 0
            ? `[${formatCooldown(ipRateLimitResetSec)}]`
            : "[LIMIT]"
          : "[READY]";

  const actuatorTagClass = failoverMode
    ? "border-amber-500/35 bg-amber-500/10 text-amber-300"
    : isCameraMoving
      ? "border-rose-500/45 bg-rose-500/15 text-rose-300"
      : cooldownDisplaySec > 0 || isIpLimited
        ? "border-amber-500/35 bg-amber-500/10 text-amber-300"
        : "border-amber-500/45 bg-amber-500/15 text-amber-300 shadow-[0_0_10px_rgba(217,147,53,0.18)]";

  return (
    <div className="os-scroll-hidden flex h-full w-full flex-col justify-between gap-2 px-3 py-2">
      {/* Compact Engineer Identity Block (sibling controls — no nested <a> inside <button>) */}
      <section aria-label="Engineer summary" className="shrink-0">
        <div className="group relative w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2.5 text-left transition-colors hover:border-emerald-500/40">
          <button
            type="button"
            onClick={() => openApp("about")}
            onPointerEnter={() => onPrefetchScreen?.("about")}
            onFocus={() => onPrefetchScreen?.("about")}
            aria-label="Open full bio for Matej Žgela"
            className="absolute inset-0 z-0 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-emerald-400"
          />
          <div className="pointer-events-none relative z-10">
            <div className="flex items-baseline justify-between gap-2">
              <h1 className="text-sm font-semibold tracking-tight text-[var(--text-primary)] lg:hidden">
                {PROFILE.name.toUpperCase()}
              </h1>
              <p className="hidden text-sm font-semibold tracking-tight text-[var(--text-primary)] lg:block">
                {PROFILE.name.toUpperCase()}
              </p>
              <div className="flex shrink-0 items-center gap-1.5">
                <a
                  href={BOOKING_URL || MAILTO_INTRO_URL}
                  target={BOOKING_URL ? "_blank" : undefined}
                  rel={BOOKING_URL ? "noreferrer" : undefined}
                  onClick={() => trackEvent("external_link", "mobile-home-book")}
                  className="pointer-events-auto relative z-20 rounded border border-emerald-500/45 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[8.5px] font-semibold uppercase tracking-wide text-emerald-300 lg:hidden"
                >
                  {BOOKING_URL ? "Book 15m" : "Intro"}
                </a>
                <span className="font-mono text-[9px] uppercase tracking-wider text-emerald-400">
                  Pula, HR
                </span>
              </div>
            </div>
            <p className="text-[11px] font-medium text-[var(--text-secondary)]">
              {lensMeta.roleTitle}
            </p>
            <p className="mt-0.5 truncate font-mono text-[9px] text-[var(--text-muted)]">
              {PROFILE.primaryStack}
            </p>
            <p className="mt-0.5 truncate font-mono text-[9px] text-emerald-400/90">
              EU/UK/US Global Remote · HR Hybrid · Direct / EoR / B2B
            </p>
            <div className="mt-1 flex items-center justify-between gap-2 font-mono text-[9.5px] text-[var(--text-muted)]">
              <span className="truncate">
                Bare-Metal Phone Cloud • Snapdragon 730 • Node 22
              </span>
              <span className="shrink-0 text-[9px] text-[var(--text-muted)] group-hover:text-emerald-400">
                Full bio →
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Single Entry Point: Telemetry Dashboard Widget */}
      <button
        type="button"
        onClick={() => openApp("telemetry")}
        onPointerEnter={() => onPrefetchScreen?.("telemetry")}
        onFocus={() => onPrefetchScreen?.("telemetry")}
        aria-label="Open Telemetry Dashboard"
        className="group w-full shrink-0 cursor-pointer rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-left transition-colors hover:border-emerald-500/40"
      >
        <div className="flex items-center justify-between font-mono text-[10px] tracking-wider">
          <span className="font-semibold text-[var(--text-primary)]">
            TELEMETRY DASHBOARD
          </span>
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1 font-semibold ${liveBadgeColor}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${liveBadgeDot}`} />
              <span>{liveBadgeText}</span>
            </span>
            <span className="text-[9px] text-[var(--text-muted)] group-hover:text-emerald-400">
              Inspect →
            </span>
          </div>
        </div>

        <svg
          viewBox="0 0 260 42"
          aria-hidden="true"
          className="mt-1 h-9 w-full overflow-visible"
        >
          <line x1="0" y1="10" x2="260" y2="10" stroke="rgba(255,255,255,0.06)" strokeWidth="0.75" />
          <line x1="0" y1="21" x2="260" y2="21" stroke="rgba(255,255,255,0.06)" strokeWidth="0.75" />
          <line x1="0" y1="32" x2="260" y2="32" stroke="rgba(255,255,255,0.06)" strokeWidth="0.75" />
          {linePath ? (
            <>
              {areaPath ? <path d={areaPath} fill="#10b981" fillOpacity="0.16" /> : null}
              <path
                d={linePath}
                fill="none"
                stroke="#10b981"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          ) : (
            <text
              x="130"
              y="24"
              textAnchor="middle"
              fill={failoverMode ? "#f59e0b" : "#8b949e"}
              fontSize="8"
              fontFamily="JetBrains Mono, monospace"
              letterSpacing="1"
            >
              {failoverMode ? "FAILOVER · LIVE METRICS PAUSED" : "ACQUIRING STREAM…"}
            </text>
          )}
        </svg>

        <div className="mt-1 flex items-center justify-between gap-1 border-t border-[var(--border-hairline)] pt-1 font-mono text-[9px] tabular-nums text-[var(--text-secondary)]">
          <span>{batteryTemp}</span>
          <span className="text-white/20">•</span>
          <span>{ramText}</span>
          <span className="text-white/20">•</span>
          <span className="truncate">{uptimeText}</span>
          <span className="text-white/20">•</span>
          <span
            title="Battery charging capped at 80% for 24/7 Li-ion health"
            className={
              data && data.batteryPct !== null
                ? powerMode === "ups"
                  ? "text-amber-300"
                  : "text-emerald-400"
                : "text-[var(--text-muted)]"
            }
          >
            {batteryText}
          </span>
        </div>
      </button>

      {/* Clean 2x2 Primary App Grid (Zero Redundancy) */}
      <div
        role="navigation"
        aria-label="MatejOS Applications"
        className="grid flex-1 min-h-0 grid-cols-2 grid-rows-2 gap-2"
      >
        <button
          type="button"
          onClick={() => openApp("actuator")}
          onPointerEnter={() => onPrefetchScreen?.("actuator")}
          onFocus={() => onPrefetchScreen?.("actuator")}
          className="flex min-h-[48px] cursor-pointer flex-col justify-between rounded-xl border border-amber-500/30 bg-[var(--bg-card)] p-2.5 text-left transition-colors hover:border-amber-400/60"
        >
          <div className="flex items-start justify-between">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-500/35 bg-amber-500/10 text-amber-300">
              <CameraIcon className="h-3.5 w-3.5" />
            </span>
            <span
              className={`rounded border px-1.5 py-0.5 font-mono text-[8.5px] font-semibold tabular-nums ${actuatorTagClass}`}
            >
              {actuatorTag}
            </span>
          </div>
          <div>
            <p className="text-xs font-semibold text-[var(--text-primary)]">Ping My Desk</p>
            <p className="font-mono text-[9px] text-[var(--text-muted)]">Pop phone in Pula</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => openApp("architecture")}
          onPointerEnter={() => onPrefetchScreen?.("architecture")}
          onFocus={() => onPrefetchScreen?.("architecture")}
          className="flex min-h-[48px] cursor-pointer flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5 text-left transition-colors hover:border-white/25"
        >
          <div className="flex items-start justify-between">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-secondary)]">
              <ArchitectureIcon className="h-3.5 w-3.5" />
            </span>
            <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono text-[8.5px] text-[var(--text-muted)]">
              4 NODES
            </span>
          </div>
          <div>
            <p className="text-xs font-semibold text-[var(--text-primary)]">Architecture</p>
            <p className="font-mono text-[9px] text-[var(--text-muted)]">System Flow</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => openApp("projects")}
          onPointerEnter={() => onPrefetchScreen?.("projects")}
          onFocus={() => onPrefetchScreen?.("projects")}
          className="flex min-h-[48px] cursor-pointer flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5 text-left transition-colors hover:border-white/25"
        >
          <div className="flex items-start justify-between">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-secondary)]">
              <FolderStackIcon className="h-3.5 w-3.5" />
            </span>
            <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono text-[8.5px] text-[var(--text-muted)]">
              FULL-STACK
            </span>
          </div>
          <div>
            <p className="text-xs font-semibold text-[var(--text-primary)]">Case Studies</p>
            <p className="font-mono text-[9px] text-[var(--text-muted)]">
              {PROJECTS.length} projects
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => openApp("experience")}
          onPointerEnter={() => onPrefetchScreen?.("experience")}
          onFocus={() => onPrefetchScreen?.("experience")}
          className="flex min-h-[48px] cursor-pointer flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5 text-left transition-colors hover:border-white/25"
        >
          <div className="flex items-start justify-between">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-secondary)]">
              <BriefcaseIcon className="h-3.5 w-3.5" />
            </span>
            <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono text-[8.5px] text-[var(--text-muted)]">
              4+ YRS
            </span>
          </div>
          <div>
            <p className="text-xs font-semibold text-[var(--text-primary)]">Experience</p>
            <p className="font-mono text-[9px] text-[var(--text-muted)]">Cognism • In2</p>
          </div>
        </button>
      </div>

      {/* Bottom 4-Icon Dock + Compact Privacy Pill */}
      <div className="shrink-0 space-y-1.5">
        <div
          aria-label="Quick Contact Dock"
          className="grid grid-cols-4 gap-2"
        >
          <a
            href={PROFILE.cvPath}
            download={PROFILE.cvDownloadName}
            aria-label="Download CV"
            onClick={() => trackEvent("cv_download", "os-dock")}
            className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)]/90 text-[var(--text-primary)] transition-colors hover:border-emerald-500/45"
          >
            <DownloadIcon className="h-4 w-4 text-emerald-400" />
            <span className="font-mono text-[9px] font-semibold">CV</span>
          </a>

          {PROFILE.links.map((link) => {
            const Icon =
              link.id === "github"
                ? GitHubIcon
                : link.id === "linkedin"
                  ? LinkedInIcon
                  : MailIcon;
            return (
              <a
                key={link.id}
                href={link.href}
                target={link.external ? "_blank" : undefined}
                rel={link.external ? "noreferrer" : undefined}
                aria-label={link.label}
                onClick={() => trackEvent("external_link", `os-dock-${link.id}`)}
                className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)]/90 text-[var(--text-secondary)] transition-colors hover:border-white/25 hover:text-[var(--text-primary)]"
              >
                <Icon className="h-4 w-4" />
                <span className="font-mono text-[9px]">{link.label}</span>
              </a>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => openApp("privacy")}
          onPointerEnter={() => onPrefetchScreen?.("privacy")}
          className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)]/60 px-2.5 py-1 font-mono text-[9.5px] text-[var(--text-muted)] transition-colors hover:border-white/20 hover:text-[var(--text-primary)]"
        >
          <span className="inline-flex items-center gap-1.5">
            <ShieldLockIcon className="h-3 w-3 text-emerald-400" />
            <span>Privacy &amp; GDPR Logs</span>
          </span>
          <span
            className={
              consent === "accepted"
                ? "text-emerald-400"
                : consent === "declined"
                  ? "text-[var(--text-secondary)]"
                  : "text-amber-400"
            }
          >
            {consent === "accepted"
              ? "OPT-IN"
              : consent === "declined"
                ? "DECLINED"
                : "COOKIELESS"}
          </span>
        </button>
      </div>
    </div>
  );
}
