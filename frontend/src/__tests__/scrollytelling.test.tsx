import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExperienceSection } from "../components/ExperienceSection";
import { GlobalScrollHud } from "../components/GlobalScrollHud";
import { Mi9tHardwareStage } from "../components/Mi9tHardwareStage";
import { ProjectsSection } from "../components/ProjectsSection";
import { ScrollytellingStage } from "../components/ScrollytellingStage";
import {
  ARCHITECTURE_TRADEOFFS,
  EXPERIENCE,
  PHONE_CLOUD_ACTUATOR_URL,
  SCROLL_CHAPTERS,
} from "../data/profile";
import { PROJECTS } from "../data/projects";
import {
  computeBeatOpacity,
  computeClimaxFactor,
  computeHardwareVisuals,
  getActiveHardwareBeat,
  getSteppedIndex,
  type HardwareBeatIndex,
} from "../lib/scrollytelling";
import { useStageStore } from "../stores/useStageStore";
import { useTelemetryStore } from "../stores/useTelemetryStore";

function mockMatchMedia(opts: { desktop: boolean; reducedMotion: boolean }) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => {
      const matches =
        query === "(min-width: 1024px)"
          ? opts.desktop
          : query === "(prefers-reduced-motion: reduce)"
            ? opts.reducedMotion
            : false;
      return {
        matches,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      };
    }),
  });
}

describe("full-site scrollytelling math invariants", () => {
  it("guarantees zero overlap between adjacent Act I beats and clean breathing gaps", () => {
    for (let step = 0; step <= 1000; step++) {
      const p = step / 1000;
      const opacities = ([0, 1, 2, 3] as const).map((beat) =>
        computeBeatOpacity(p, beat),
      );
      const visibleCount = opacities.filter((o) => o > 0).length;
      expect(visibleCount).toBeLessThanOrEqual(1);
    }

    for (const boundary of [0.25, 0.5, 0.75]) {
      for (const beat of [0, 1, 2, 3] as const) {
        expect(computeBeatOpacity(boundary, beat)).toBe(0);
      }
    }

    expect(computeBeatOpacity(0, 0)).toBe(1);
    expect(computeBeatOpacity(1, 3)).toBe(1);
    expect(computeClimaxFactor(0.89)).toBe(1);
    expect(computeClimaxFactor(0.1)).toBe(0);
    expect(getActiveHardwareBeat(0.05)).toBe(0);
    expect(getActiveHardwareBeat(0.375)).toBe(1);
    expect(getActiveHardwareBeat(0.625)).toBe(2);
    expect(getActiveHardwareBeat(0.89)).toBe(3);

    const climaxVisuals = computeHardwareVisuals(0.89);
    expect(climaxVisuals.climaxFactor).toBe(1);
    expect(climaxVisuals.cameraExtension).toBe(1);

    expect(getSteppedIndex(0, 6)).toBe(0);
    expect(getSteppedIndex(0.5, 6)).toBe(3);
    expect(getSteppedIndex(1, 6)).toBe(5);
    expect(getSteppedIndex(0.99, 4)).toBe(3);
  });
});

describe("Full-Site Scrollytelling Components", () => {
  beforeEach(() => {
    useStageStore.getState().resetForTest();
    useTelemetryStore.getState().resetForTest();
    useTelemetryStore.getState().applyTelemetry({
      device: "Xiaomi Mi 9T (Snapdragon 730)",
      uptimeSec: 1200,
      loadAvg1m: 0.25,
      memUsedPct: 52,
      batteryPct: 80,
      batteryTempC: 33.1,
      batteryStatus: "CHARGING",
      totalPings: 12,
      cooldownRemainingSec: 0,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("never auto-triggers POST /api/ping-desk on mount, scroll, or chapter jumps", async () => {
    mockMatchMedia({ desktop: true, reducedMotion: false });
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const scrollToSpy = vi.spyOn(window, "scrollTo").mockImplementation(() => {});

    render(
      <>
        <ScrollytellingStage />
        <ProjectsSection />
        <ExperienceSection />
        <GlobalScrollHud />
      </>,
    );

    fireEvent.scroll(window);
    const railNav = screen.getByRole("navigation", { name: /story chapters/i });
    expect(railNav).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /jump to chapter/i })).toHaveLength(
      SCROLL_CHAPTERS.length,
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /trigger camera motor/i }));
    await user.click(screen.getByRole("button", { name: /jump to chapter 05: case studies/i }));
    expect(scrollToSpy).toHaveBeenCalled();

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("renders reference-matched Beat 01 editorial hero, all 5 tradeoffs, and PingDeskCard", async () => {
    mockMatchMedia({ desktop: true, reducedMotion: false });
    const user = userEvent.setup();

    const { unmount } = render(<ScrollytellingStage />);

    expect(
      screen.getByRole("heading", { name: /hosted on the hardware\./i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /ping the desk\./i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /download cv/i })).toHaveAttribute(
      "href",
      "/MatejZgela_CV.pdf",
    );
    expect(screen.getByRole("link", { name: /github/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /linkedin/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /email/i })).toBeInTheDocument();
    unmount();

    mockMatchMedia({ desktop: false, reducedMotion: false });
    render(<ScrollytellingStage />);

    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(ARCHITECTURE_TRADEOFFS.length);

    const fifthTab = screen.getByRole("tab", { name: /05 no live feed/i });
    await user.click(fifthTab);
    expect(screen.getByRole("link", { name: /inspect server\.js/i })).toHaveAttribute(
      "href",
      PHONE_CLOUD_ACTUATOR_URL,
    );

    expect(screen.getByRole("button", { name: /raise desk camera/i })).toBeInTheDocument();
    expect(screen.getByText("Why no live camera feed?")).toBeInTheDocument();
  });

  it("renders Act II ProjectsSection with all 9 selectable case studies and blueprints", async () => {
    mockMatchMedia({ desktop: true, reducedMotion: false });
    const user = userEvent.setup();

    render(<ProjectsSection />);

    expect(
      screen.getByRole("heading", { name: /production systems\./i }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("tab")).toHaveLength(PROJECTS.length);
    expect(screen.getByTestId("project-blueprint-phone-cloud")).toBeInTheDocument();

    const archiveBtn = screen.getByRole("tab", { name: /07 protaxi/i });
    await user.click(archiveBtn);
    expect(screen.getByRole("heading", { name: /protaxi pula/i })).toBeInTheDocument();
    expect(screen.getByTestId("project-blueprint-protaxi-pula")).toBeInTheDocument();
  });

  it("renders Act III ExperienceSection with all 4 career milestones and hiring links", () => {
    mockMatchMedia({ desktop: true, reducedMotion: false });

    render(<ExperienceSection />);

    expect(
      screen.getByRole("heading", { name: /career evidence\./i }),
    ).toBeInTheDocument();
    for (const item of EXPERIENCE) {
      expect(screen.getAllByText(item.organization).length).toBeGreaterThanOrEqual(1);
    }
    expect(screen.getByRole("button", { name: /ping matej's desk/i })).toBeInTheDocument();
  });

  it("synchronizes Mi9tHardwareStage with live SSE telemetry, sparkline history, and pingTrace phases", async () => {
    useTelemetryStore.getState().applyTelemetry({
      device: "Xiaomi Mi 9T (Snapdragon 730)",
      uptimeSec: 1260,
      loadAvg1m: 0.42,
      memUsedPct: 54,
      batteryPct: 80,
      batteryTempC: 33.4,
      batteryStatus: "CHARGING",
      totalPings: 13,
      cooldownRemainingSec: 0,
    });

    render(<Mi9tHardwareStage staticBeat={3 as HardwareBeatIndex} />);

    const stage = screen.getByTestId("mi9t-hardware-stage");
    expect(stage).toHaveAttribute("data-actuator-phase", "idle");
    expect(screen.getByText(/80% · charging/i)).toBeInTheDocument();
    expect(screen.getByText(/33\.4°C/i)).toBeInTheDocument();
    expect(screen.getByText("13 pings")).toBeInTheDocument();

    useTelemetryStore.getState().beginPingTrace("ping-123");
    useTelemetryStore.getState().appendPingTrace({
      pingId: "ping-123",
      stage: "INTENT_SENT",
      detail: "am start STILL_IMAGE_CAMERA_SECURE",
      status: "ok",
      elapsedMs: 12,
    });

    await waitFor(() => {
      expect(stage).toHaveAttribute("data-actuator-phase", "intent_sent");
    });

    useTelemetryStore.getState().appendPingTrace({
      pingId: "ping-123",
      stage: "MOTOR_UP",
      detail: "Holding 3500ms",
      status: "ok",
      elapsedMs: 240,
    });

    await waitFor(() => {
      expect(stage).toHaveAttribute("data-actuator-phase", "motor_up");
    });

    useTelemetryStore.getState().appendPingTrace({
      pingId: "ping-123",
      stage: "HOME_RETURN",
      detail: "Returning HOME",
      status: "ok",
      elapsedMs: 3750,
    });

    await waitFor(() => {
      expect(stage).toHaveAttribute("data-actuator-phase", "home_return");
    });
  });

  it("falls back to stacked editorial mode without GlobalScrollHud on mobile or reduced motion", () => {
    mockMatchMedia({ desktop: false, reducedMotion: false });
    const { unmount } = render(
      <>
        <ScrollytellingStage />
        <ProjectsSection />
        <ExperienceSection />
        <GlobalScrollHud />
      </>,
    );
    expect(screen.queryByRole("navigation", { name: /story chapters/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /raise desk camera/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /show 3 more case studies/i })).toBeInTheDocument();
    unmount();

    mockMatchMedia({ desktop: true, reducedMotion: true });
    render(
      <>
        <ScrollytellingStage />
        <ProjectsSection />
        <ExperienceSection />
        <GlobalScrollHud />
      </>,
    );
    expect(screen.queryByRole("navigation", { name: /story chapters/i })).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /hosted on the hardware\./i }),
    ).toBeInTheDocument();
  });
});
