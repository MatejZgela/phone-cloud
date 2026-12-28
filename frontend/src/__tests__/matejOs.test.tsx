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
      memTotalGb: 5.5,
      batteryPct: 80,
      batteryTempC: 36.5,
      batteryStatus: "CHARGING",
      totalPings: 14,
      cooldownRemainingSec: 0,
      cameraBusy: false,
      cameraPhase: "idle",
      activeStreams: 1,
      maxStreams: 50,
    });
  });

  afterEach(() => {
    document.querySelector('meta[name="phone-cloud-failover"]')?.remove();
    document.querySelector('meta[name="phone-cloud-failover-drill"]')?.remove();
    resetTelemetryStreamForTest();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("renders identity block on Home with in-phone consent notification and never auto-triggers POST /api/ping-desk", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const user = userEvent.setup();

    render(<App />);

    const shell = screen.getByTestId("matej-os-shell");
    expect(shell).toHaveAttribute("data-screen", "home");

    // Cookie notification lives inside MatejOsShell so the bottom dock stays unobstructed
    const consentRegion = within(shell).getByRole("region", {
      name: /privacy and analytics preferences/i,
    });
    expect(within(consentRegion).getByRole("button", { name: /^accept$/i })).toBeInTheDocument();
    expect(within(consentRegion).getByRole("button", { name: /^decline$/i })).toBeInTheDocument();

    const hudPanel = screen.getByRole("complementary", {
      name: /engineer credentials and quick actions/i,
    });
    expect(within(hudPanel).getByText(/eu citizen · direct \/ eor \/ b2b/i)).toBeInTheDocument();
    expect(within(hudPanel).queryByText(/copy email/i)).not.toBeInTheDocument();
    expect(within(hudPanel).getByText("SYNCING")).toHaveClass(
      "shrink-0",
      "whitespace-nowrap",
    );

    const engineerSummary = screen.getByRole("region", { name: /engineer summary/i });
    expect(within(engineerSummary).getAllByText(/matej žgela/i).length).toBeGreaterThanOrEqual(1);
    expect(within(engineerSummary).getByText(/direct \/ eor \/ b2b/i)).toBeInTheDocument();

    const appsNav = screen.getByRole("navigation", { name: /matejos applications/i });
    expect(within(appsNav).getAllByRole("button")).toHaveLength(4);
    expect(within(appsNav).queryByRole("button", { name: /telemetry/i })).not.toBeInTheDocument();
    expect(within(appsNav).getByText("4 NODES")).toBeInTheDocument();
    expect(within(appsNav).getByText("FULL-STACK")).toBeInTheDocument();
    expect(within(appsNav).getByText("4+ YRS")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /open full bio for matej žgela/i }));
    expect(shell).toHaveAttribute("data-screen", "about");
    expect(await screen.findByText(/core engineering stack/i)).toBeInTheDocument();
    expect(screen.getByText(/croatian \(native\) · english \(c2\)/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /back to home/i }));
    expect(shell).toHaveAttribute("data-screen", "home");

    await user.click(
      within(screen.getByRole("banner")).getByRole("button", { name: /ping matej's desk/i }),
    );
    expect(shell).toHaveAttribute("data-screen", "actuator");
    expect(await screen.findByText(/standby · retracted/i)).toBeInTheDocument();

    // Only ledger fetch (optional) may run — never POST /api/ping-desk
    const pingCalls = fetchSpy.mock.calls.filter(([url]) => String(url).includes("ping-desk"));
    expect(pingCalls).toHaveLength(0);
  });

  it("navigates across MatejOS apps and supports Back button, gesture pill, and Escape", async () => {
    const user = userEvent.setup();
    render(<App />);

    const shell = screen.getByTestId("matej-os-shell");

    await user.click(screen.getByRole("button", { name: /open telemetry dashboard/i }));
    expect(shell).toHaveAttribute("data-screen", "telemetry");
    expect(await screen.findByText(/cpu load average/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /back to home/i }));
    expect(shell).toHaveAttribute("data-screen", "home");

    await user.click(
      within(screen.getByRole("navigation", { name: /matejos applications/i })).getByRole(
        "button",
        { name: /architecture/i },
      ),
    );
    expect(shell).toHaveAttribute("data-screen", "architecture");
    expect(await screen.findByText("6 Architecture Tradeoffs")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /return to matejos home/i }));
    expect(shell).toHaveAttribute("data-screen", "home");

    await user.click(screen.getByRole("button", { name: /privacy & gdpr logs/i }));
    expect(shell).toHaveAttribute("data-screen", "privacy");
    const statusSection = await screen.findByRole("region", {
      name: /current visitor consent status/i,
    });
    expect(within(statusSection).getByText(/default · tier 1/i)).toBeInTheDocument();

    const acceptBtn = within(statusSection).getByRole("button", { name: /^accept$/i });
    const declineBtn = within(statusSection).getByRole("button", {
      name: /^decline \/ withdraw$/i,
    });
    await user.click(acceptBtn);
    expect(within(statusSection).getByText(/opt-in · tier 2/i)).toBeInTheDocument();
    await user.click(declineBtn);
    expect(within(statusSection).getByText(/declined · tier 1/i)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(shell).toHaveAttribute("data-screen", "home");
  });

  it("uses real memTotalGb and synchronizes global real-world camera state across visitors", async () => {
    render(<App />);

    const chassis = screen.getByTestId("mi9t-chassis");
    expect(chassis).toHaveAttribute("data-actuator-phase", "idle");
    expect(screen.getAllByText(/80% \[cap\]/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/36\.5°c/i)).toBeInTheDocument();
    expect(screen.getByText(/1\.65 \/ 5\.5 gb/i)).toBeInTheDocument();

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
      memTotalGb: 5.5,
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

  it("inspects all 4 architecture nodes, 6 tradeoffs, and Chaos Drill CTA", async () => {
    const user = userEvent.setup();
    render(<App />);

    const appsNav = screen.getByRole("navigation", { name: /matejos applications/i });
    await user.click(within(appsNav).getByRole("button", { name: /architecture/i }));

    expect(await screen.findByText("6 Architecture Tradeoffs")).toBeInTheDocument();
    expect(screen.getByText(/worker ready in repo/i)).toBeInTheDocument();

    for (const node of ARCHITECTURE_NODES) {
      expect(screen.getByText(node.title)).toBeInTheDocument();
      expect(screen.getByTitle(node.subtitle)).toBeInTheDocument();
    }

    await user.click(screen.getByRole("button", { name: /android 17 intent/i }));
    expect(screen.getByText(/execfile\('am', \.\.\.\)/i)).toBeInTheDocument();

    for (const tradeoff of ARCHITECTURE_TRADEOFFS) {
      expect(screen.getByRole("button", { name: tradeoff.shortLabel })).toBeInTheDocument();
    }
  });

  it("renders Flagship (5) incl. Cognism, expands More Projects (5), uses accessible figure diagrams, and gates project_click", async () => {
    const sendBeaconMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, "sendBeacon", {
      configurable: true,
      value: sendBeaconMock,
    });

    const user = userEvent.setup();
    render(<App />);

    const shell = screen.getByTestId("matej-os-shell");
    const appsNav = screen.getByRole("navigation", { name: /matejos applications/i });
    await user.click(within(appsNav).getByRole("button", { name: /case studies/i }));

    expect(await within(shell).findByText("10 Selected Projects")).toBeInTheDocument();
    expect(within(shell).getByText("Flagship (5)")).toBeInTheDocument();

    const flagshipProjects = PROJECTS.filter((project) => project.featured);
    const moreProjects = PROJECTS.filter((project) => !project.featured);
    expect(flagshipProjects).toHaveLength(5);
    expect(moreProjects).toHaveLength(5);

    for (const project of flagshipProjects) {
      expect(within(shell).getByText(project.name)).toBeInTheDocument();
    }
    for (const project of moreProjects) {
      expect(within(shell).queryByText(project.name)).not.toBeInTheDocument();
    }

    await user.click(within(shell).getByRole("button", { name: /more projects \(5\)/i }));
    for (const project of moreProjects) {
      expect(within(shell).getByText(project.name)).toBeInTheDocument();
    }

    await user.click(within(shell).getByRole("button", { name: /client portal ai/i }));
    expect(
      within(shell).getByRole("figure", { name: /architecture diagram/i }),
    ).toBeInTheDocument();
    expect(sendBeaconMock).not.toHaveBeenCalled();

    useConsentStore.setState({ consent: "accepted" });
    await user.click(within(shell).getByRole("button", { name: /crewsignum/i }));
    expect(sendBeaconMock).toHaveBeenCalledWith(
      "/api/event",
      expect.any(Blob),
    );
  });

  it("default-expands Cognism in Experience and links to the Cognism flagship case study", async () => {
    const user = userEvent.setup();
    render(<App />);

    const shell = screen.getByTestId("matej-os-shell");
    const appsNav = screen.getByRole("navigation", { name: /matejos applications/i });
    await user.click(within(appsNav).getByRole("button", { name: /experience/i }));

    expect(await within(shell).findByText(/-25%/)).toBeInTheDocument();
    expect(within(shell).getByText(/150\+ prs\/year/i)).toBeInTheDocument();
    for (const item of EXPERIENCE) {
      expect(within(shell).getByText(item.organization)).toBeInTheDocument();
    }

    await user.click(within(shell).getByRole("button", { name: /view architecture case study/i }));
    expect(shell).toHaveAttribute("data-screen", "projects");
    expect(await within(shell).findByText(/strangler-fig ui migrations/i)).toBeInTheDocument();
  });

  it("enters calm read-only failover mode without fake sparkline or fake 80% battery", async () => {
    useTelemetryStore.getState().resetForTest();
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
    expect(screen.getByText(/failover · live metrics paused/i)).toBeInTheDocument();
    expect(screen.queryByText(/80% \[cap\]/i)).not.toBeInTheDocument();

    await user.click(
      within(screen.getByRole("banner")).getByRole("button", { name: /ping matej's desk/i }),
    );
    const pingBtn = await screen.findByRole("button", {
      name: /mi 9t offline · edge failover/i,
    });
    expect(pingBtn).toBeDisabled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("reserves headroom above the pop-up camera callout and shows IP limit instead of READY", async () => {
    useTelemetryStore.getState().applyPingQuota({
      limit: 2,
      remaining: 0,
      resetSec: 300,
    });

    const user = userEvent.setup();
    render(<App />);

    const desktopCallout = screen
      .getByText(/\[MOTORIZED POP-UP ACTUATOR —/i)
      .closest("div");
    expect(desktopCallout).toHaveClass("pb-12", "z-10");

    const appsNav = screen.getByRole("navigation", { name: /matejos applications/i });
    const actuatorTile = within(appsNav).getByRole("button", { name: /ping my desk/i });
    expect(within(actuatorTile).getByText("[5m 00s]")).toBeInTheDocument();
    expect(within(actuatorTile).queryByText("[READY]")).not.toBeInTheDocument();

    await user.click(actuatorTile);
    expect(await screen.findByText("LIMIT 5m 00s")).toBeInTheDocument();
    expect(screen.queryByText("READY")).not.toBeInTheDocument();
  });

  it("displays incoming Telegram replies as an in-phone heads-up notification even on Home", async () => {
    const user = userEvent.setup();
    render(<App />);

    const shell = screen.getByTestId("matej-os-shell");
    expect(shell).toHaveAttribute("data-screen", "home");

    useTelemetryStore.getState().beginPingTrace("hometrace123");
    useTelemetryStore.getState().reconcilePingTrace("homeack12345", []);
    useTelemetryStore.getState().applyPingAck({
      pingId: "homeack12345",
      kind: "preset",
      label: "Matej acknowledged from Pula",
      reply: "Saw the camera pop up! Grab a 15-min intro slot directly here:",
      ackedAt: "2026-12-22T18:45:00.000Z",
      ctaUrl: "https://cal.com/matej-zgela/15min",
      ctaLabel: "Book 15-Min Intro",
    });

    const notif = await within(shell).findByRole("status", {
      name: /live telegram reply from matej/i,
    });
    expect(within(notif).getByText(/matej acknowledged from pula/i)).toBeInTheDocument();
    expect(
      within(notif).getByText(/saw the camera pop up! grab a 15-min intro slot directly here:/i),
    ).toBeInTheDocument();
    expect(within(notif).getByRole("link", { name: /book 15-min intro/i })).toHaveAttribute(
      "href",
      "https://cal.com/matej-zgela/15min",
    );

    await user.click(within(notif).getByRole("button", { name: /^dismiss$/i }));
    await waitFor(() => {
      expect(
        within(shell).queryByRole("status", { name: /live telegram reply from matej/i }),
      ).not.toBeInTheDocument();
    });
  });

  it("shows truthful, non-overlapping battery status on AC loss without lightning icon or guessed hours", async () => {
    useTelemetryStore.getState().applyTelemetry({
      device: "Xiaomi Mi 9T (Snapdragon 730)",
      uptimeSec: 3680,
      loadAvg1m: 0.32,
      memUsedPct: 29,
      memTotalGb: 5.5,
      batteryPct: 78,
      batteryTempC: 32.5,
      batteryStatus: "DISCHARGING",
      totalPings: 14,
      cooldownRemainingSec: 0,
      cameraBusy: false,
      cameraPhase: "idle",
      powerMode: "ups",
    });

    const user = userEvent.setup();
    render(<App />);

    const topStatus = screen.getByRole("status");
    expect(topStatus).toHaveTextContent("AC POWER LOST IN PULA · RUNNING ON BATTERY (78%)");
    expect(topStatus.textContent).not.toContain("⚡");
    expect(topStatus.textContent).not.toMatch(/\bEST\b|\d+\.\d+h/i);

    const shell = screen.getByTestId("matej-os-shell");
    expect(within(shell).queryByText(/AC LOST/i)).not.toBeInTheDocument();
    expect(within(shell).queryByText(/⚡/)).not.toBeInTheDocument();
    expect(within(shell).getByText("78% BAT")).toBeInTheDocument();

    const onBatBtn = within(shell).getByRole("button", {
      name: /ac power lost, running on battery at 78%/i,
    });
    expect(onBatBtn).toHaveTextContent("ON BAT 78%");

    await user.click(onBatBtn);
    expect(shell).toHaveAttribute("data-screen", "telemetry");
    expect(await within(shell).findByText("AC Lost · Battery")).toBeInTheDocument();
    expect(within(shell).queryByText("Cap Policy 80%")).not.toBeInTheDocument();
  });

  it("adapts headline for /brief/fullstack, avoids nested interactive controls, and discloses /for/:code and Cal.com", async () => {
    useOsStore.getState().setRoleLens("fullstack");
    const user = userEvent.setup();
    render(<App />);

    expect(
      screen.getAllByText("Senior Full-Stack & Systems Software Engineer").length,
    ).toBeGreaterThanOrEqual(1);

    const nested = document.querySelectorAll("button a, button button, a button, a a");
    expect(nested.length).toBe(0);

    await user.click(screen.getByRole("button", { name: /privacy & gdpr logs/i }));
    expect((await screen.findAllByText(/\/for\/:code/i)).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Cal\.com/i).length).toBeGreaterThanOrEqual(1);
  });
});
