import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PingDeskCard } from "../components/PingDeskCard";
import { TelegramAckNotification } from "../components/TelegramAckNotification";
import { useTelemetryStore } from "../stores/useTelemetryStore";

describe("PingDeskCard", () => {
  beforeEach(() => {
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

  it("never calls POST /api/ping-desk automatically on mount", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<PingDeskCard />);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("handles 200 OK by showing confirmation, clearing inputs, and entering cooldown", async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ ok: true, message: "Camera raised on Matej’s desk in Pula!" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(<PingDeskCard />);

    const senderInput = screen.getByLabelText(/your name or company/i);
    const noteInput = screen.getByLabelText(/short note/i);
    await user.type(senderInput, "Acme Hiring");
    await user.type(noteInput, "Senior Frontend role");
    await user.click(screen.getByRole("button", { name: /ping matej's desk/i }));

    await waitFor(() => {
      expect(screen.getByText(/camera raised on matej’s desk in pula!/i)).toBeInTheDocument();
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/ping-desk",
      expect.objectContaining({
        method: "POST",
      }),
    );
    expect(senderInput).toHaveValue("");
    expect(noteInput).toHaveValue("");
    expect(screen.getByRole("button", { name: /motor cooling down/i })).toBeDisabled();
  });

  it("handles 429 global motor cooldown with retryAfterSec countdown", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: "Hardware motor cooling down", retryAfterSec: 42 }),
        { status: 429, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(<PingDeskCard />);
    await user.click(screen.getByRole("button", { name: /ping matej's desk/i }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /motor cooling down · 42s/i })).toBeDisabled();
    });
    expect(screen.getByText(/ready again in 42s/i)).toBeInTheDocument();
  });

  it("handles 429 per-IP rate limit without retryAfterSec cleanly and without NaN", async () => {
    const user = userEvent.setup();
    const ipMessage =
      "Desk camera rate limit reached for this network (2 pings / 15 min). Please try again in 15 minutes.";
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ error: ipMessage }), {
        status: 429,
        headers: { "Content-Type": "application/json" },
      }),
    );

    render(<PingDeskCard />);
    await user.click(screen.getByRole("button", { name: /ping matej's desk/i }));

    await waitFor(() => {
      expect(screen.getByText(ipMessage)).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /desk camera limit reached/i })).toBeDisabled();
    expect(document.body.textContent).not.toContain("NaN");
  });

  it("handles 500 hardware failure while preserving user inputs", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: "Hardware trigger failed", detail: "Command timed out" }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(<PingDeskCard />);

    const senderInput = screen.getByLabelText(/your name or company/i);
    const noteInput = screen.getByLabelText(/short note/i);
    await user.type(senderInput, "Jane");
    await user.type(noteInput, "Keep my text");
    await user.click(screen.getByRole("button", { name: /ping matej's desk/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/hardware trigger failed: command timed out/i);
    });
    expect(senderInput).toHaveValue("Jane");
    expect(noteInput).toHaveValue("Keep my text");
    expect(screen.getByRole("button", { name: /ping matej's desk/i })).toBeEnabled();
  });

  it("renders the live monospace actuation trace, server.js link, live Telegram quick-reply, and privacy callout", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockImplementationOnce(async (_url, init) => {
      const parsedBody = JSON.parse(String(init?.body || "{}")) as {
        pingId?: string;
        traceId?: string;
      };
      expect(parsedBody.pingId).toBeUndefined();
      expect(typeof parsedBody.traceId).toBe("string");
      const serverPid = "serverpid0000001";
      return new Response(
        JSON.stringify({
          ok: true,
          pingId: serverPid,
          telegramSent: true,
          message: "Camera raised on Matej’s desk in Pula!",
          trace: [
            {
              pingId: serverPid,
              traceId: parsedBody.traceId,
              stage: "INTENT_SENT",
              detail: "am start STILL_IMAGE_CAMERA_SECURE (front)",
              status: "ok",
              elapsedMs: 12,
            },
            {
              pingId: serverPid,
              traceId: parsedBody.traceId,
              stage: "MOTOR_UP",
              detail: "Front camera active · holding 3500ms",
              status: "ok",
              elapsedMs: 240,
            },
            {
              pingId: serverPid,
              traceId: parsedBody.traceId,
              stage: "HOME_RETURN",
              detail: "am start HOME · stepper motor retracting",
              status: "ok",
              elapsedMs: 3760,
            },
            {
              pingId: serverPid,
              traceId: parsedBody.traceId,
              stage: "TELEGRAM_OK",
              detail: "Telegram Bot #1 alert dispatched",
              status: "ok",
              elapsedMs: 3910,
            },
          ],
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

    expect(screen.getByText(/why no live camera feed\?/i)).toBeInTheDocument();
    const sourceLinks = screen.getAllByRole("link", { name: /server\.js/i });
    expect(sourceLinks.length).toBeGreaterThanOrEqual(1);
    expect(sourceLinks[0]).toHaveAttribute(
      "href",
      "https://github.com/MatejZgela/phone-cloud/blob/master/server.js",
    );

    await user.click(screen.getByRole("button", { name: /ping matej's desk/i }));

    await waitFor(() => {
      expect(screen.getByText("INTENT_SENT")).toBeInTheDocument();
      expect(screen.getByText("MOTOR_UP")).toBeInTheDocument();
      expect(screen.getByText("HOME_RETURN")).toBeInTheDocument();
      expect(screen.getByText("TELEGRAM_OK")).toBeInTheDocument();
    });

    const activePingId = useTelemetryStore.getState().activePingId;
    expect(activePingId).toBeTruthy();
    useTelemetryStore.getState().applyPingAck({
      pingId: activePingId!,
      kind: "preset",
      label: "Matej acknowledged from Pula",
      reply: "Matej saw the camera pop up and waved back from Pula!",
      ackedAt: "2026-12-17T10:30:00.000Z",
    });

    await waitFor(() => {
      expect(screen.getByText(/matej acknowledged from pula/i)).toBeInTheDocument();
      expect(
        screen.getByText(/matej saw the camera pop up and waved back from pula!/i),
      ).toBeInTheDocument();
    });
  });

  it("disables the button proactively before clicking when per-IP quota is exhausted", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    useTelemetryStore.getState().applyPingQuota({
      limit: 2,
      remaining: 0,
      resetSec: 480,
    });

    render(<PingDeskCard />);

    const btn = screen.getByRole("button", { name: /desk camera limit reached · 8m 00s/i });
    expect(btn).toBeDisabled();
    expect(screen.getByText(/0\/2 left · resets 8m 00s/i)).toBeInTheDocument();
    expect(screen.getByText(/ready again in 8m 00s/i)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("reconciles edge failover 503 as success when SSE trace already confirmed MOTOR_UP", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockImplementationOnce(async (_url, init) => {
      const parsedBody = JSON.parse(String(init?.body || "{}")) as { traceId?: string };
      useTelemetryStore.getState().appendPingTrace({
        pingId: "server-failover-1",
        traceId: parsedBody.traceId,
        stage: "MOTOR_UP",
        detail: "am=confirmed (120ms) · holding 3500ms",
        status: "ok",
        elapsedMs: 120,
      });
      return new Response(
        JSON.stringify({
          error: "Mi 9T origin offline — viewing edge failover mirror",
          failover: true,
        }),
        { status: 503, headers: { "Content-Type": "application/json" } },
      );
    });

    render(<PingDeskCard />);
    await user.click(screen.getByRole("button", { name: /ping matej's desk/i }));

    await waitFor(() => {
      expect(screen.getByText(/camera raised on matej’s desk in pula!/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/viewing edge failover mirror/i)).not.toBeInTheDocument();
  });

  it("never shows edge failover mirror copy while SSE is live if actuator proxy times out", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: "Mi 9T origin offline — viewing edge failover mirror",
          failover: true,
        }),
        { status: 503, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(<PingDeskCard />);
    await user.click(screen.getByRole("button", { name: /ping matej's desk/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/mi 9t is still online/i);
    });
    expect(screen.queryByText(/viewing edge failover mirror/i)).not.toBeInTheDocument();
  });
});
