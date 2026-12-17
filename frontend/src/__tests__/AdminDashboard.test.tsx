import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminDashboard from "../components/AdminDashboard";

describe("AdminDashboard", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("prompts for Bearer token and renders stats upon authentication", async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          generatedAt: "2026-12-16T18:00:00.000Z",
          retentionDays: 90,
          windows: {
            "24h": { totalVisits: 14, uniqueVisitors: 9, returningVisitors: 2 },
            "7d": { totalVisits: 50, uniqueVisitors: 31, returningVisitors: 5 },
            "30d": { totalVisits: 120, uniqueVisitors: 88, returningVisitors: 11 },
          },
          devices: [{ deviceType: "desktop", count: 90 }],
          topLocations: [{ country: "HR", city: "Pula", count: 42 }],
          attribution: [{ source: "linkedin", count: 18 }],
          events: {
            cvDownloads: 7,
            topProjects: [{ target: "phone-cloud", count: 12 }],
            externalLinks: [],
            scrollMilestones: [{ milestone: "100", count: 6 }],
          },
          totalPings: 4,
          recentPings: [
            {
              id: 1,
              created_at: "2026-12-16 17:00:00",
              sender: "Acme Recruiter",
              note: "Nice setup",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(<AdminDashboard />);

    await user.type(screen.getByLabelText(/admin bearer token/i), "my-secret-token");
    await user.click(screen.getByRole("button", { name: /unlock dashboard/i }));

    await waitFor(() => {
      expect(screen.getByText(/Pula, HR/)).toBeInTheDocument();
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/admin/stats",
      expect.objectContaining({
        headers: { Authorization: "Bearer my-secret-token" },
      }),
    );
    expect(screen.getByText(/Acme Recruiter/)).toBeInTheDocument();
    expect(screen.getByText(/project: phone-cloud/)).toBeInTheDocument();
  });
});
