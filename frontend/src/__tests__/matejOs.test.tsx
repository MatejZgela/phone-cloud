import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { ARCHITECTURE_NODES, ARCHITECTURE_TRADEOFFS, EXPERIENCE } from "../data/profile";
import { PROJECTS } from "../data/projects";
import { resetTelemetryStreamForTest } from "../services/telemetryStream";
import { useConsentStore } from "../stores/useConsentStore";
import { useOsStore } from "../stores/useOsStore";
import { useTelemetryStore } from "../stores/useTelemetryStore";

class StubEventSource {
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  addEventListener(): void {}
  removeEventListener(): void {}
  close(): void {}
}

describe("MatejOS Zero-Scroll Phone Simulator", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, "", "/");
    vi.stubGlobal("EventSource", StubEventSource);
    useOsStore.getState().resetForTest();
    useConsentStore.getState().resetForTest();
    useTelemetryStore.getState().resetForTest();
    useTelemetryStore.getState().applyTelemetry({
      device: "Xiaomi Mi 9T (Snapdragon 730)",
      uptimeSec: 3665,
      loadAvg1m: 0.34,
      memUsedPct: 30,
      batteryPct: 80,
      batteryTempC: 36.5,
      batteryStatus: "CHARGING",
      totalPings: 14,
      cooldownRemainingSec: 0,
      cameraBusy: false,
      cameraPhase: "idle",
    });
  });

  afterEach(() => {
    document.querySelector('meta[name="phone-cloud-failover"]')?.remove();
    resetTelemetryStreamForTest();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("renders identity block on Home without a duplicate Telemetry grid tile and never auto-triggers POST /api/ping-desk", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const user = userEvent.setup();

    render(<App />);

    const shell = screen.getByTestId("matej-os-shell");
    expect(shell).toHaveAttribute("data-screen", "home");

    const hudPanel = screen.getByRole("complementary", {
      name: /engineer credentials and quick actions/i,
    });
    expect(within(hudPanel).getByText(/direct \/ eor \/ b2b/i)).toBeInTheDocument();
    expect(within(hudPanel).getByText(/android 17 custom rom/i)).toBeInTheDocument();
    expect(
      within(hudPanel).getByTitle("NODE 22 • ANDROID 17 CUSTOM ROM • 80% CAP"),
    ).toBeInTheDocument();
    expect(within(hudPanel).getByText("SYNCING")).toHaveClass(
      "shrink-0",
      "whitespace-nowrap",
    );

    const engineerSummary = screen.getByRole("region", { name: /engineer summary/i });
    expect(within(engineerSummary).getByText(/matej žgela/i)).toBeInTheDocument();
    expect(within(engineerSummary).getByText(/direct \/ eor \/ b2b/i)).toBeInTheDocument();
    expect(within(engineerSummary).getByText(/bare-metal phone cloud/i)).toBeInTheDocument();

    const appsNav = screen.getByRole("navigation", { name: /matejos applications/i });
    expect(within(appsNav).getAllByRole("button")).toHaveLength(4);
    expect(within(appsNav).queryByRole("button", { name: /telemetry/i })).not.toBeInTheDocument();
    expect(within(appsNav).getByText("4 NODES")).toBeInTheDocument();
    expect(within(appsNav).getByText("FULL-STACK")).toBeInTheDocument();
    expect(within(appsNav).getByText("4+ YRS")).toBeInTheDocument();
    expect(within(appsNav).queryByText("03")).not.toBeInTheDocument();
    expect(within(appsNav).queryByText("05")).not.toBeInTheDocument();
    expect(within(appsNav).queryByText("06")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /open full bio for matej žgela/i }));
    expect(shell).toHaveAttribute("data-screen", "about");
    expect(screen.getByText(/core engineering stack/i)).toBeInTheDocument();
    expect(screen.getByText(/croatian \(native\) · english \(c2\)/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /back to home/i }));
    expect(shell).toHaveAttribute("data-screen", "home");

    await user.click(screen.getByRole("button", { name: /ping matej's desk/i }));
    expect(shell).toHaveAttribute("data-screen", "actuator");
    expect(screen.getByRole("button", { name: /back to home/i })).toBeInTheDocument();
    expect(screen.getByText(/standby · retracted/i)).toBeInTheDocument();
    expect(screen.queryByText(/mi 9t stepper rail/i)).not.toBeInTheDocument();

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("navigates across all MatejOS apps and returns home via Back button, gesture pill, and Escape", async () => {
    const user = userEvent.setup();
    render(<App />);

    const shell = screen.getByTestId("matej-os-shell");

    await user.click(screen.getByRole("button", { name: /open telemetry dashboard/i }));
    expect(shell).toHaveAttribute("data-screen", "telemetry");
    expect(screen.getByText(/cpu load average/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /back to home/i }));
    expect(shell).toHaveAttribute("data-screen", "home");

    await user.click(
      within(screen.getByRole("navigation", { name: /matejos applications/i })).getByRole(
        "button",
        { name: /architecture/i },
      ),
    );
    expect(shell).toHaveAttribute("data-screen", "architecture");
    expect(screen.queryByText("03 //")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /return to matejos home/i }));
    expect(shell).toHaveAttribute("data-screen", "home");

    await user.click(screen.getByRole("button", { name: /privacy & gdpr logs/i }));
    expect(shell).toHaveAttribute("data-screen", "privacy");
    const statusSection = screen.getByRole("region", {
      name: /current visitor consent status/i,
    });
    expect(
      within(statusSection).getByText(/default · tier 1/i),
    ).toBeInTheDocument();

    const acceptBtn = within(statusSection).getByRole("button", { name: /^accept$/i });
    const declineBtn = within(statusSection).getByRole("button", {
      name: /^decline \/ withdraw$/i,
    });
    expect(acceptBtn).toHaveAttribute("aria-pressed", "false");
    expect(declineBtn).toHaveAttribute("aria-pressed", "false");

    await user.click(acceptBtn);
    expect(within(statusSection).getByText(/opt-in · tier 2/i)).toBeInTheDocument();
    expect(within(statusSection).getByRole("button", { name: /accepted/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await user.click(
      within(statusSection).getByRole("button", { name: /decline \/ withdraw/i }),
    );
    expect(within(statusSection).getByText(/declined · tier 1/i)).toBeInTheDocument();
    expect(within(statusSection).getByRole("button", { name: /declined/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    fireEvent.keyDown(window, { key: "Escape" });
    expect(shell).toHaveAttribute("data-screen", "home");
  });

  it("starts camera retracted and synchronizes global real-world camera state across all visitors", async () => {
    render(<App />);

    const chassis = screen.getByTestId("mi9t-chassis");
    expect(chassis).toHaveAttribute("data-actuator-phase", "idle");
    expect(screen.getAllByText(/80% \[cap\]/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/36\.5°c/i)).toBeInTheDocument();
    expect(screen.getByText(/1\.80 \/ 6 gb/i)).toBeInTheDocument();

    // Even when another visitor triggers the camera (different pingId), global chassis reflects it
    useTelemetryStore.getState().appendPingTrace({
      pingId: "other-visitor-ping",
      stage: "INTENT_SENT",
      detail: "am start STILL_IMAGE_CAMERA_SECURE",
      status: "ok",
      elapsedMs: 12,
    });

    await waitFor(() => {
      expect(chassis).toHaveAttribute("data-actuator-phase", "intent_sent");
    });

    useTelemetryStore.getState().appendPingTrace({
      pingId: "other-visitor-ping",
      stage: "MOTOR_UP",
      detail: "Holding 3500ms",
      status: "ok",
      elapsedMs: 250,
    });

    await waitFor(() => {
      expect(chassis).toHaveAttribute("data-actuator-phase", "motor_up");
    });

    useTelemetryStore.getState().appendPingTrace({
      pingId: "other-visitor-ping",
      stage: "HOME_RETURN",
      detail: "Returning HOME",
      status: "ok",
      elapsedMs: 3750,
    });

    await waitFor(() => {
      expect(chassis).toHaveAttribute("data-actuator-phase", "home_return");
    });

    useTelemetryStore.getState().applyTelemetry({
      device: "Xiaomi Mi 9T (Snapdragon 730)",
      uptimeSec: 3670,
      loadAvg1m: 0.35,
      memUsedPct: 30,
      batteryPct: 80,
      batteryTempC: 36.5,
      batteryStatus: "CHARGING",
      totalPings: 15,
      cooldownRemainingSec: 55,
      cameraBusy: false,
      cameraPhase: "idle",
    });

    await waitFor(() => {
      expect(chassis).toHaveAttribute("data-actuator-phase", "idle");
    });
  });

  it("inspects all 4 architecture nodes and 6 tradeoffs in Architecture App", async () => {
    const user = userEvent.setup();
    render(<App />);

    const appsNav = screen.getByRole("navigation", { name: /matejos applications/i });
    await user.click(within(appsNav).getByRole("button", { name: /architecture/i }));

    expect(screen.getByText("6 Architecture Tradeoffs")).toBeInTheDocument();

    for (const node of ARCHITECTURE_NODES) {
      expect(screen.getByText(node.title)).toBeInTheDocument();
      expect(screen.getByTitle(node.subtitle)).toBeInTheDocument();
    }

    await user.click(screen.getByRole("button", { name: /android 17 intent/i }));
    expect(screen.getByText(/execfile\('am', \.\.\.\)/i)).toBeInTheDocument();

    for (const tradeoff of ARCHITECTURE_TRADEOFFS) {
      expect(screen.getByRole("button", { name: tradeoff.shortLabel })).toBeInTheDocument();
    }

    await user.click(screen.getByRole("button", { name: /05 no live feed/i }));
    expect(screen.getByText(/keep the lens covered and mic blocked/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /06 single-node & offline/i }));
    expect(screen.getByText(/embrace single-node honesty/i)).toBeInTheDocument();
  });

  it("renders Flagship (4) Case Studies immediately, expands More Projects (5), shows redacted diagrams, and gates project_click", async () => {
    const sendBeaconMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, "sendBeacon", {
      configurable: true,
      value: sendBeaconMock,
    });

    const user = userEvent.setup();
    render(<App />);

    const appsNav = screen.getByRole("navigation", { name: /matejos applications/i });
    await user.click(within(appsNav).getByRole("button", { name: /case studies/i }));

    expect(screen.getByText("9 Selected Projects")).toBeInTheDocument();
    expect(screen.getByText("Flagship (4)")).toBeInTheDocument();

    const flagshipProjects = PROJECTS.filter((project) => project.featured);
    const moreProjects = PROJECTS.filter((project) => !project.featured);
    expect(flagshipProjects).toHaveLength(4);
    expect(moreProjects).toHaveLength(5);

    for (const project of flagshipProjects) {
      expect(screen.getByText(project.name)).toBeInTheDocument();
    }
    expect(screen.getByTitle(flagshipProjects[0]!.name)).toBeInTheDocument();
    for (const project of moreProjects) {
      expect(screen.queryByText(project.name)).not.toBeInTheDocument();
    }

    await user.click(screen.getByRole("button", { name: /more projects \(5\)/i }));
    for (const project of moreProjects) {
      expect(screen.getByText(project.name)).toBeInTheDocument();
    }
    expect(screen.queryByText(/BIGMATH\.FACTORIALROW/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/archive/i)).not.toBeInTheDocument();
    expect(screen.getAllByText("2026")).toHaveLength(PROJECTS.length);
    expect(screen.getAllByText("OSS")).toHaveLength(2);
    expect(screen.getAllByText("Private")).toHaveLength(4);

    await user.click(screen.getByRole("button", { name: /motolog/i }));
    expect(screen.getByRole("link", { name: /source repo/i })).toHaveAttribute(
      "href",
      "https://github.com/MatejZgela/MotoLog",
    );

    await user.click(screen.getByRole("button", { name: /excel factorial row/i }));
    expect(screen.getByRole("link", { name: /source repo/i })).toHaveAttribute(
      "href",
      "https://github.com/MatejZgela/excel-factorial-addin",
    );

    await user.click(screen.getByRole("button", { name: /marsonia/i }));
    expect(screen.getByRole("link", { name: /live site/i })).toHaveAttribute(
      "href",
      "https://marsonia.hr/",
    );

    await user.click(screen.getByRole("button", { name: /client portal ai/i }));
    expect(
      screen.getByRole("img", { name: /redacted architecture diagram/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/ai-assisted client onboarding and document collection/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/sanitized architecture & code walkthrough available during interviews/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /request walkthrough/i })).toHaveAttribute(
      "href",
      "mailto:mat.zgela@gmail.com?subject=Architecture%20walkthrough%20request%3A%20Client%20Portal%20AI",
    );
    expect(sendBeaconMock).not.toHaveBeenCalled();

    useConsentStore.setState({ consent: "accepted" });
    await user.click(screen.getByRole("button", { name: /crewsignum/i }));
    expect(sendBeaconMock).toHaveBeenCalledWith(
      "/api/event",
      expect.any(Blob),
    );
  });

  it("renders all 4 Experience milestones collapsed and expands metrics/outcomes in place", async () => {
    const user = userEvent.setup();
    render(<App />);

    const appsNav = screen.getByRole("navigation", { name: /matejos applications/i });
    await user.click(within(appsNav).getByRole("button", { name: /experience/i }));

    for (const item of EXPERIENCE) {
      expect(screen.getByText(item.organization)).toBeInTheDocument();
      expect(screen.getByTitle(item.role)).toBeInTheDocument();
      expect(screen.getByTitle(item.location)).toBeInTheDocument();
    }
    expect(screen.getByText("Apr 2022 – May 2026")).toHaveClass(
      "shrink-0",
      "whitespace-nowrap",
    );

    await user.click(screen.getByRole("button", { name: /cognism/i }));
    expect(screen.getByText(/-25%/)).toBeInTheDocument();
    expect(screen.getByText(/150\+ prs\/year/i)).toBeInTheDocument();
  });

  it("enters calm read-only failover mode when edge failover meta tag is present", async () => {
    const meta = document.createElement("meta");
    meta.name = "phone-cloud-failover";
    meta.content = "true";
    document.head.appendChild(meta);

    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getAllByText("FAILOVER").length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByText(/\[PAUSED\]/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /ping matej's desk/i }));
    const pingBtn = screen.getByRole("button", {
      name: /mi 9t offline · edge failover/i,
    });
    expect(pingBtn).toBeDisabled();
    expect(
      screen.getByText(/viewing the static edge failover mirror/i),
    ).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
