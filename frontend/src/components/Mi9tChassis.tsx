import type { ReactNode } from "react";
import {
  useTelemetryStore,
  type HardwareActuatorPhase,
} from "../stores/useTelemetryStore";

interface Mi9tChassisProps {
  readonly children: ReactNode;
}

function getCameraOffsetPx(phase: HardwareActuatorPhase): number {
  switch (phase) {
    case "motor_up":
      return 0;
    case "intent_sent":
      return 10;
    case "home_return":
      return 32;
    case "error":
    case "idle":
      return 44;
  }
}

export function Mi9tChassis({ children }: Mi9tChassisProps) {
  const status = useTelemetryStore((s) => s.status);
  const hardwareCameraPhase = useTelemetryStore((s) => s.hardwareCameraPhase);

  const isActuating =
    hardwareCameraPhase === "intent_sent" || hardwareCameraPhase === "motor_up";
  const isMoving = hardwareCameraPhase !== "idle" && hardwareCameraPhase !== "error";
  const cameraOffsetPx = getCameraOffsetPx(hardwareCameraPhase);

  const ledRingClass =
    hardwareCameraPhase === "error"
      ? "border-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.75)]"
      : isActuating
        ? "border-rose-400 shadow-[0_0_18px_rgba(244,63,94,0.95)]"
        : "border-rose-500/75";

  const powerBtnClass =
    status === "live"
      ? "bg-rose-500/85"
      : status === "offline"
        ? "bg-rose-700/80"
        : "bg-amber-500/80";

  return (
    <div
      data-testid="mi9t-chassis"
      data-actuator-phase={hardwareCameraPhase}
      className="relative flex h-full w-full items-center justify-center p-2 pt-3 lg:h-auto lg:w-auto lg:p-0"
    >
      {/* Desktop subtle blueprint PCB traces behind chassis */}
      <svg
        viewBox="0 0 460 640"
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-14 -inset-y-6 hidden h-[calc(100%+48px)] w-[calc(100%+112px)] text-white/[0.06] lg:block"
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
        <circle cx="22" cy="268" r="2.2" fill="none" stroke="currentColor" strokeWidth="1" />
        <circle cx="22" cy="454" r="2.2" fill="none" stroke="currentColor" strokeWidth="1" />
        <path
          d="M388 195h38l12 12v60M388 295h28M388 395h36l12 12v48M388 175v260"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
        />
        <circle cx="438" cy="267" r="2.2" fill="none" stroke="currentColor" strokeWidth="1" />
        <circle cx="436" cy="455" r="2.2" fill="none" stroke="currentColor" strokeWidth="1" />
      </svg>

      <div className="relative flex h-full w-full max-w-[420px] flex-col items-center justify-center lg:h-auto lg:w-auto lg:max-w-none">
        {/* Desktop callout label + pop-up headroom */}
        <div className="pointer-events-none hidden lg:flex w-[340px] items-center justify-end gap-2 pb-6 font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
          <span className="h-[1px] w-8 bg-white/20" />
          <span className={isActuating ? "text-rose-300" : "text-[var(--text-secondary)]"}>
            [MOTORIZED POP-UP ACTUATOR — {isActuating ? "LIVE" : "RETRACTED"}]
          </span>
        </div>

        {/* Physical Phone Body (Mobile: sleek bezel silhouette; Desktop: larger Mi 9T chassis) */}
        <div className="relative h-full w-full lg:h-[min(680px,calc(100dvh-132px))] lg:w-[min(362px,max(316px,calc((100dvh-132px)*0.52)))]">
          {/* Motorized Pop-Up Camera Module (strictly retracted flush when idle; slides up on live actuation) */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute left-9 z-0 overflow-hidden transition-opacity duration-200 lg:left-10 ${
              isMoving ? "opacity-100" : "opacity-0"
            } -top-[28px] h-[30px] w-[44px] lg:-top-[42px] lg:h-[44px] lg:w-[54px]`}
          >
            <div
              style={{
                transform: `translate3d(0, ${cameraOffsetPx}px, 0)`,
              }}
              className="relative flex h-full w-full flex-col items-center justify-center rounded-t-lg border border-b-0 border-white/20 bg-gradient-to-b from-[#1d2228] to-[#111519] pt-1 transition-transform duration-300 ease-out"
            >
              <div
                className={`flex h-5 w-5 items-center justify-center rounded-full border-2 bg-[#07090b] transition-all duration-200 lg:h-6 lg:w-6 ${ledRingClass}`}
              >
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

          {/* Right-Edge Volume Rocker + Crimson Power Button */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-[2px] top-20 h-12 w-[2px] rounded-r bg-white/20 lg:-right-[3px] lg:top-24 lg:h-14 lg:w-[3px]"
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -right-[2px] top-36 h-7 w-[2px] rounded-r transition-colors lg:-right-[3px] lg:top-44 lg:h-8 lg:w-[3px] ${powerBtnClass}`}
          />

          {/* Outer Bezel */}
          <div className="relative z-10 h-full w-full overflow-hidden rounded-[30px] border border-white/15 bg-gradient-to-b from-[#181c21] via-[#101418] to-[#0c0f12] p-[5px] shadow-[0_24px_64px_rgba(0,0,0,0.8)] lg:rounded-[36px] lg:p-[8px] lg:shadow-[0_28px_80px_rgba(0,0,0,0.85)]">
            {/* Top-edge pop-up camera slot seam */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute left-9 top-0 h-[2px] w-[44px] transition-colors lg:left-10 lg:w-[54px] ${
                isActuating ? "bg-rose-400/80" : "bg-white/30"
              }`}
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
