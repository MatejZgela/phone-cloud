import type { ReactNode } from "react";
import { useOsStore } from "../stores/useOsStore";
import {
  useTelemetryStore,
  type HardwareActuatorPhase,
} from "../stores/useTelemetryStore";

interface Mi9tChassisProps {
  readonly children: ReactNode;
}

function getCameraOffsetPct(phase: HardwareActuatorPhase): number {
  switch (phase) {
    case "intent_sent":
    case "motor_up":
      return 0;
    case "home_return":
    case "error":
    case "idle":
      return 105;
  }
}

export function Mi9tChassis({ children }: Mi9tChassisProps) {
  const status = useTelemetryStore((s) => s.status);
  const failoverMode = useTelemetryStore((s) => s.failoverMode);
  const hardwareCameraPhase = useTelemetryStore((s) => s.hardwareCameraPhase);
  const batteryTempC = useTelemetryStore((s) => s.data?.batteryTempC ?? null);
  const activePingPop = useTelemetryStore((s) => s.data?.activePingPop ?? null);
  const ssePulseSeq = useTelemetryStore((s) => s.ssePulseSeq);
  const toggleWireXray = useOsStore((s) => s.toggleWireXray);

  const isActuating =
    !failoverMode &&
    (hardwareCameraPhase === "intent_sent" || hardwareCameraPhase === "motor_up");
  const isMoving =
    !failoverMode && hardwareCameraPhase !== "idle" && hardwareCameraPhase !== "error";
  const cameraOffsetPct = getCameraOffsetPct(failoverMode ? "idle" : hardwareCameraPhase);

  const ledRingClass =
    hardwareCameraPhase === "error"
      ? "border-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.75)]"
      : isActuating
        ? "border-rose-400 shadow-[0_0_18px_rgba(244,63,94,0.95)]"
        : "border-rose-500/75";

  const seamThermalClass = isActuating
    ? "bg-rose-400/90"
    : batteryTempC !== null && batteryTempC >= 45
      ? "bg-rose-500/75"
      : batteryTempC !== null && batteryTempC >= 40
        ? "bg-amber-400/75"
        : "bg-white/30";

  const powerBtnClass =
    status === "live"
      ? "bg-rose-500/85 hover:bg-rose-400"
      : status === "snapshot"
        ? "bg-amber-400/85 hover:bg-amber-300"
        : status === "offline"
          ? "bg-rose-700/80 hover:bg-rose-600"
          : "bg-amber-500/80 hover:bg-amber-400";

  return (
    <div
      data-testid="mi9t-chassis"
      data-actuator-phase={failoverMode ? "idle" : hardwareCameraPhase}
      className="relative flex flex-1 w-full items-center justify-center px-2 pb-2 pt-3 lg:flex-none lg:h-auto lg:w-auto lg:p-0"
    >
      {/* Desktop subtle blueprint PCB traces behind chassis (pulse on real SSE & pings) */}
      <svg
        viewBox="0 0 460 640"
        aria-hidden="true"
        className="pointer-events-none absolute -inset-y-6 hidden h-[calc(100%+48px)] text-white/[0.06] lg:block lg:-inset-x-6 lg:w-[calc(100%+48px)] xl:-inset-x-14 xl:w-[calc(100%+112px)]"
      >
        <path
          d="M24 44h16M32 36v16M420 44h16M428 36v16M24 596h16M32 588v16M420 596h16M428 588v16"
          stroke="currentColor"
          strokeWidth="1"
        />
        <path
          d="M72 200H34l-12 12v56M72 292H44M72 390H32l-10 10v54M72 175v260"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
        />
        {ssePulseSeq > 0 && status === "live" ? (
          <path
            key={`sse-${ssePulseSeq}`}
            d="M72 200H34l-12 12v56"
            fill="none"
            stroke="#10b981"
            strokeWidth="1.5"
            className="pcb-trace-pulse"
          />
        ) : null}
        <circle cx="22" cy="268" r="2.2" fill="none" stroke="currentColor" strokeWidth="1" />
        <circle cx="22" cy="454" r="2.2" fill="none" stroke="currentColor" strokeWidth="1" />
        <path
          d="M388 195h38l12 12v60M388 295h28M388 395h36l12 12v48M388 175v260"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
        />
        {isActuating ? (
          <path
            d="M388 395h36l12 12v48"
            fill="none"
            stroke="#f43f5e"
            strokeWidth="1.6"
            className="pcb-trace-pulse"
          />
        ) : null}
        <circle cx="438" cy="267" r="2.2" fill="none" stroke="currentColor" strokeWidth="1" />
        <circle cx="436" cy="455" r="2.2" fill="none" stroke="currentColor" strokeWidth="1" />
      </svg>

      <div className="relative flex w-full max-w-[420px] flex-1 flex-col items-center justify-center lg:flex-none lg:h-auto lg:w-auto lg:max-w-none">
        {/* Mobile compact headroom callout so pop-up camera clears cleanly with zero clipping */}
        <div className="pointer-events-none relative z-10 flex w-full items-center justify-end gap-1.5 pb-8 pr-3 font-mono text-[8.5px] uppercase tracking-[0.12em] text-[var(--text-muted)] lg:hidden">
          <span className="h-[1px] w-5 bg-white/20" />
          <span className={isActuating ? "text-rose-300" : "text-[var(--text-secondary)]"}>
            {isActuating
              ? activePingPop
                ? `ACTUATOR LIVE [${activePingPop}]`
                : "POP-UP ACTUATOR — LIVE"
              : "MI 9T · POP-UP RETRACTED"}
          </span>
        </div>

        {/* Desktop callout label + pop-up headroom */}
        <div className="pointer-events-none relative z-10 hidden lg:flex w-full items-center justify-end gap-2 pb-12 font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
          <span className="h-[1px] w-8 bg-white/20" />
          <span className={isActuating ? "text-rose-300" : "text-[var(--text-secondary)]"}>
            [MOTORIZED POP-UP ACTUATOR —{" "}
            {isActuating
              ? activePingPop
                ? `LIVE · ${activePingPop}`
                : "LIVE"
              : "RETRACTED"}
            ]
          </span>
        </div>

        {/* Physical Phone Body (Preserved on both Mobile & Desktop) */}
        <div className="relative h-[max(540px,calc(100dvh-68px))] w-full lg:h-[clamp(560px,calc(100dvh-156px),680px)] lg:w-[clamp(320px,calc((100dvh-156px)*0.52),362px)] lg:flex-none">
          {/* Motorized Pop-Up Camera Module (percentage offsets prevent clipping on mobile & desktop) */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute left-9 z-0 overflow-hidden transition-opacity duration-200 lg:left-10 ${
              isMoving ? "opacity-100" : "opacity-0"
            } -top-[28px] h-[30px] w-[44px] lg:-top-[42px] lg:h-[44px] lg:w-[54px]`}
          >
            <div
              style={{
                transform: `translate3d(0, ${cameraOffsetPct}%, 0)`,
              }}
              className="relative flex h-full w-full flex-col items-center justify-center rounded-t-lg border border-b-0 border-white/20 bg-gradient-to-b from-[#1d2228] to-[#111519] pt-1 transition-transform duration-500 ease-out"
            >
              <div
                className={`relative flex h-5 w-5 items-center justify-center rounded-full border-2 bg-[#07090b] transition-all duration-200 lg:h-6 lg:w-6 ${ledRingClass}`}
              >
                {hardwareCameraPhase === "motor_up" ? (
                  <svg
                    viewBox="0 0 28 28"
                    className="pointer-events-none absolute -inset-1 h-[calc(100%+8px)] w-[calc(100%+8px)] -rotate-90"
                  >
                    <circle
                      cx="14"
                      cy="14"
                      r="12"
                      fill="none"
                      stroke="#fb7185"
                      strokeWidth="1.5"
                      strokeDasharray="75.4"
                      strokeDashoffset="0"
                      className="transition-all duration-[3500ms] ease-linear"
                    />
                  </svg>
                ) : null}
                <div className="flex h-2.5 w-2.5 items-center justify-center rounded-full border border-white/15 bg-[#12161c] lg:h-3 lg:w-3">
                  <span
                    className={`h-1 w-1 rounded-full ${
                      isActuating ? "bg-rose-400" : "bg-white/30"
                    }`}
                  />
                </div>
              </div>
              <span className="mt-0.5 hidden font-mono text-[5.5px] tracking-widest text-[var(--text-muted)] lg:block">
                COVERED
              </span>
            </div>
          </div>

          {/* Right-Edge Volume Rocker */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-[2px] top-20 h-12 w-[2px] rounded-r bg-white/20 lg:-right-[3px] lg:top-24 lg:h-14 lg:w-[3px]"
          />
          {/* Interactive Crimson Power Button -> toggles Wire X-Ray Drawer */}
          <button
            type="button"
            onClick={toggleWireXray}
            title="Toggle SSE Wire X-Ray Inspector (Ctrl+Shift+X)"
            aria-label="Toggle SSE Wire X-Ray Inspector"
            className={`absolute -right-[4px] top-36 z-20 h-8 w-[6px] cursor-pointer rounded-r transition-all active:translate-x-[1px] lg:-right-[5px] lg:top-44 lg:h-9 lg:w-[7px] ${powerBtnClass}`}
          />

          {/* Outer Bezel */}
          <div className="relative z-10 h-full w-full overflow-hidden rounded-[30px] border border-white/15 bg-gradient-to-b from-[#181c21] via-[#101418] to-[#0c0f12] p-[5px] shadow-[0_24px_64px_rgba(0,0,0,0.8)] lg:rounded-[36px] lg:p-[8px] lg:shadow-[0_28px_80px_rgba(0,0,0,0.85)]">
            {/* Top-edge pop-up camera slot seam (subtle thermal tint) */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute left-9 top-0 h-[2px] w-[44px] transition-colors lg:left-10 lg:w-[54px] ${seamThermalClass}`}
            />
            {/* Notchless AMOLED screen */}
            <div className="relative h-full w-full overflow-hidden rounded-[25px] border border-white/10 bg-[var(--bg-screen)] lg:rounded-[28px]">
              {children}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
