import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CommandPalette } from "../components/CommandPalette";
import { PingDeskCard } from "../components/PingDeskCard";
import { TelegramAckNotification } from "../components/TelegramAckNotification";
import { RayCastingGeofenceLab } from "../components/labs/RayCastingGeofenceLab";
import { evaluateRayCast } from "../lib/rayCast";
import { sortProjectsForLens } from "../lib/roleLens";
import { useOsStore } from "../stores/useOsStore";
import { useTelemetryStore } from "../stores/useTelemetryStore";
import { PROJECTS } from "../data/projects";

describe("Upgraded Portfolio Features", () => {
  beforeEach(() => {
    useOsStore.getState().resetForTest();
    useTelemetryStore.getState().resetForTest();
    useTelemetryStore.getState().applyTelemetry({
      device: "Xiaomi Mi 9T (Snapdragon 730)",
      uptimeSec: 1200,
      loadAvg1m: 0.25,
      memUsedPct: 40,
      memTotalGb: 5.5,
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

  it("evaluates concave Ray-Casting geofencing and flushes offline WAL queue on reconnect", async () => {
    expect(evaluateRayCast({ x: 76, y: 58 }).inside).toBe(true);
    expect(evaluateRayCast({ x: 126, y: 108 }).inside).toBe(false); // concave notch

    const user = userEvent.setup();
    render(<RayCastingGeofenceLab />);

    expect(screen.getByText(/inside \(1 odd\)/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /simulate cell drop/i }));
    await user.click(screen.getByRole("button", { name: /clock in/i }));
    expect(screen.getByText(/wal queued/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /reconnect/i }));
    expect(screen.getByText(/synced 201/i)).toBeInTheDocument();
  });

  it("reorders projects cleanly using allowlisted role lenses and normalizes legacy aliases", () => {
    const frontendOrder = sortProjectsForLens(PROJECTS, "frontend").map((p) => p.id);
    expect(frontendOrder[0]).toBe("cognism-architecture");
    expect(frontendOrder[1]).toBe("phone-cloud");

    const aiOrder = sortProjectsForLens(PROJECTS, "ai").map((p) => p.id);
    expect(aiOrder[0]).toBe("client-portal-ai");

    const fdeOrder = sortProjectsForLens(PROJECTS, "fde").map((p) => p.id);
    expect(fdeOrder[0]).toBe("phone-cloud");
    expect(fdeOrder[1]).toBe("crewsignum");
  });

  it("filters and runs actions in CommandPalette via keyboard", async () => {
    const user = userEvent.setup();
    useOsStore.setState({ commandPaletteOpen: true });
    render(<CommandPalette />);

    const input = screen.getByRole("combobox");
    await user.type(input, "crewsignum");
    expect(screen.getByRole("option", { name: /crewsignum/i })).toBeInTheDocument();
    await user.keyboard("{Enter}");
    expect(useOsStore.getState().commandPaletteOpen).toBe(false);
    expect(useOsStore.getState().currentScreen).toBe("projects");
    expect(useOsStore.getState().selectedItemId).toBe("crewsignum");
  });

  it("sends hiring intent from PingDeskCard and renders live Cal.com booking CTA from Telegram ack", async () => {
    const user = userEvent.setup();
    let capturedBody: Record<string, unknown> = {};
    vi.spyOn(globalThis, "fetch").mockImplementationOnce(async (_url, init) => {
      capturedBody = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          ok: true,
          pingId: "serverfeat000001",
          message: "Camera raised on Matej’s desk in Pula!",
          entryHash: "abcdef1234567890",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    render(
      <>
        <TelegramAckNotification />
        <PingDeskCard />
      </>,
    );
    await user.click(screen.getByRole("button", { name: /hiring \/ interview/i }));
    await user.click(screen.getByRole("button", { name: /ping matej's desk/i }));

    await waitFor(() => {
      expect(capturedBody.intent).toBe("hiring");
      expect(capturedBody.pingId).toBeUndefined();
      expect(typeof capturedBody.traceId).toBe("string");
    });

    const activePingId = useTelemetryStore.getState().activePingId!;
    expect(activePingId).toBe("serverfeat000001");
    useTelemetryStore.getState().applyPingAck({
      pingId: activePingId,
      kind: "preset",
      label: "Matej acknowledged from Pula",
      reply: "Saw the camera pop up! Grab a 15-min intro slot directly here:",
      ackedAt: "2026-12-21T12:00:00.000Z",
      ctaUrl: "https://cal.com/matej-zgela/15min",
      ctaLabel: "Book 15-Min Intro",
    });

    await waitFor(() => {
      expect(screen.getByRole("link", { name: /book 15-min intro/i })).toHaveAttribute(
        "href",
        "https://cal.com/matej-zgela/15min",
      );
    });
  });
});
