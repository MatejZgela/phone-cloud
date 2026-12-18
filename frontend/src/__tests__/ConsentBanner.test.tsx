import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConsentBanner } from "../components/ConsentBanner";
import { PrivacyModal } from "../components/PrivacyModal";
import { trackEvent } from "../lib/analytics";
import { useConsentStore } from "../stores/useConsentStore";

describe("GDPR ConsentBanner & PrivacyModal", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useConsentStore.getState().resetForTest();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders equal Accept and Decline buttons when undecided and blocks beacons before Accept", async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    const sendBeaconMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, "sendBeacon", {
      configurable: true,
      value: sendBeaconMock,
    });

    render(
      <>
        <ConsentBanner />
        <PrivacyModal />
      </>,
    );

    const acceptBtn = screen.getByRole("button", { name: /^accept$/i });
    const declineBtn = screen.getByRole("button", { name: /^decline$/i });
    expect(acceptBtn).toBeInTheDocument();
    expect(declineBtn).toBeInTheDocument();

    // Beacons are blocked before explicit consent
    trackEvent("cv_download", "header");
    expect(sendBeaconMock).not.toHaveBeenCalled();

    // Clicking Accept persists consent, sends POST /api/consent, and enables beacons
    await user.click(acceptBtn);

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/consent",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ consent: "accepted" }),
        }),
      );
    });
    expect(useConsentStore.getState().consent).toBe("accepted");

    trackEvent("cv_download", "header");
    expect(sendBeaconMock).toHaveBeenCalledTimes(1);
    expect(sendBeaconMock.mock.calls[0]?.[0]).toBe("/api/event");
  });

  it("allows withdrawing consent through PrivacyModal", async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );

    useConsentStore.setState({ consent: "accepted", privacyModalOpen: true });

    render(<PrivacyModal />);
    expect(screen.getByText(/opt-in · tier 2/i)).toBeInTheDocument();
    expect(screen.getByText(/mat\.zgela@gmail\.com/i)).toBeInTheDocument();
    expect(screen.getByText(/azop/i)).toBeInTheDocument();
    expect(screen.getByText(/cloudflare.*sentry.*telegram/i)).toBeInTheDocument();
    expect(screen.getByText(/provided as-is/i)).toBeInTheDocument();

    const acceptBtn = screen.getByRole("button", { name: /accepted/i });
    const declineBtn = screen.getByRole("button", { name: /decline \/ withdraw/i });
    expect(acceptBtn).toHaveAttribute("aria-pressed", "true");
    expect(declineBtn).toHaveAttribute("aria-pressed", "false");

    await user.click(declineBtn);

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/consent",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ consent: "declined" }),
        }),
      );
    });
    expect(useConsentStore.getState().consent).toBe("declined");
  });
});
