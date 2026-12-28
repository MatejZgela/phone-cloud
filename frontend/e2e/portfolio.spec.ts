import { expect, test, type Page } from "@playwright/test";

const MOCK_TELEMETRY = {
  device: "Xiaomi Mi 9T (Snapdragon 730)",
  uptimeSec: 123456,
  loadAvg1m: 0.28,
  memUsedPct: 42,
  memTotalGb: 5.5,
  batteryPct: 80,
  batteryTempC: 32.4,
  batteryStatus: "CHARGING",
  totalPings: 19,
  cooldownRemainingSec: 0,
  cameraBusy: false,
  cameraPhase: "idle",
  activeStreams: 2,
  maxStreams: 50,
  powerMode: "ac",
};

async function mockAllApiRoutes(page: Page) {
  await page.route("**/api/telemetry", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      body: `data: ${JSON.stringify(MOCK_TELEMETRY)}\n\n`,
    });
  });

  await page.route("**/api/telemetry/snapshot", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(MOCK_TELEMETRY),
    });
  });

  await page.route("**/api/telemetry/history*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ samples: [], bootEvents: [], pingTimestamps: [] }),
    });
  });

  await page.route("**/api/ping-status", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ limit: 2, remaining: 2, resetSec: 0, cooldownRemainingSec: 0 }),
    });
  });

  await page.route("**/api/ledger/recent", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ pubkeyFingerprint: "mockfp", keyStorage: "ephemeral", entries: [] }),
    });
  });

  await page.route("**/.well-known/phone-cloud-pubkey.jwk", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ kty: "OKP", crv: "Ed25519", x: "mock" }),
    });
  });

  await page.route("**/api/consent", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    });
  });

  await page.route("**/api/event", async (route) => {
    await route.fulfill({
      status: 204,
      body: "",
    });
  });

  // Safety rail: ALWAYS mock POST /api/ping-desk — never hit real hardware
  await page.route("**/api/ping-desk", async (route) => {
    const serverPingId = "e2eserver0000001";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        pingId: serverPingId,
        telegramSent: true,
        message: "Camera raised on Matej’s desk in Pula!",
        entryHash: "deadbeef1234567890abcdef",
        trace: [
          {
            pingId: serverPingId,
            stage: "INTENT_SENT",
            detail: "am start STILL_IMAGE_CAMERA_SECURE (front)",
            status: "ok",
            elapsedMs: 12,
          },
          {
            pingId: serverPingId,
            stage: "MOTOR_UP",
            detail: "Front camera active · holding 3500ms",
            status: "ok",
            elapsedMs: 250,
          },
          {
            pingId: serverPingId,
            stage: "HOME_RETURN",
            detail: "am start HOME dispatched",
            status: "ok",
            elapsedMs: 3750,
          },
          {
            pingId: serverPingId,
            stage: "TELEGRAM_OK",
            detail: "Telegram Bot #1 alert dispatched",
            status: "ok",
            elapsedMs: 3900,
          },
        ],
        ipQuota: { limit: 2, remaining: 1, resetSec: 900 },
      }),
    });
  });
}

test.describe("MatejOS Portfolio E2E", () => {
  test("first visit: consent banner does not overlap identity heading and persists Accept", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await mockAllApiRoutes(page);
    await page.goto("/", { waitUntil: "domcontentloaded" });

    const consentBanner = page.getByRole("region", {
      name: /privacy and analytics preferences/i,
    });
    await expect(consentBanner).toBeVisible();

    const visibleHeading = page.locator("h1:visible").first();
    await expect(visibleHeading).toBeVisible();

    const bannerBox = await consentBanner.boundingBox();
    const headingBox = await visibleHeading.boundingBox();
    expect(bannerBox).not.toBeNull();
    expect(headingBox).not.toBeNull();
    const overlaps =
      bannerBox!.x < headingBox!.x + headingBox!.width &&
      bannerBox!.x + bannerBox!.width > headingBox!.x &&
      bannerBox!.y < headingBox!.y + headingBox!.height &&
      bannerBox!.y + bannerBox!.height > headingBox!.y;
    expect(overlaps).toBe(false);

    await consentBanner.getByRole("button", { name: /^accept$/i }).click();
    await expect(consentBanner).toBeHidden();

    await page.reload();
    await expect(consentBanner).toBeHidden();
    expect(pageErrors).toEqual([]);
  });

  test("has no nested interactive controls on Home", async ({ page }) => {
    await mockAllApiRoutes(page);
    await page.goto("/", { waitUntil: "domcontentloaded" });

    const nestedCount = await page
      .locator("button a, button button, a button, a a")
      .count();
    expect(nestedCount).toBe(0);
  });

  test("navigates core screens, shows Cognism deep dive, checks CV href, and adapts /brief/fullstack", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await mockAllApiRoutes(page);
    await page.goto("/brief/fullstack", { waitUntil: "domcontentloaded" });

    const shell = page.getByTestId("matej-os-shell");
    await expect(
      shell.getByText("Senior Full-Stack & Systems Software Engineer"),
    ).toBeVisible();

    const cvLink = page.locator('a[href="/MatejZgela_CV.pdf"]:visible').first();
    await expect(cvLink).toHaveAttribute("href", "/MatejZgela_CV.pdf");

    const consentBanner = page.getByRole("region", {
      name: /privacy and analytics preferences/i,
    });
    if (await consentBanner.isVisible()) {
      await consentBanner.getByRole("button", { name: /^decline$/i }).click();
      await expect(consentBanner).toBeHidden();
    }

    const appsNav = shell.getByRole("navigation", { name: /matejos applications/i });
    await appsNav.getByRole("button", { name: /case studies/i }).click();
    await shell.getByRole("button", { name: /cognism micro-frontend/i }).click();
    await expect(shell.getByText(/engineering deep dive/i)).toBeVisible();

    await shell.getByRole("button", { name: /back to home/i }).click();
    await appsNav.getByRole("button", { name: /architecture/i }).click();
    await expect(shell.getByText(/6 architecture tradeoffs/i)).toBeVisible();

    await shell.getByRole("button", { name: /back to home/i }).click();
    await appsNav.getByRole("button", { name: /experience/i }).click();
    await expect(shell.getByText("Cognism").first()).toBeVisible();

    await shell.getByRole("button", { name: /back to home/i }).click();
    await shell.getByRole("button", { name: /privacy & gdpr logs/i }).click();
    await expect(shell.getByText(/Cal\.com/i).first()).toBeVisible();
    await expect(shell.getByText(/\/for\/:code/i).first()).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("handles mocked Ping Desk trigger, server pingId receipt link, and cooldown state", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await mockAllApiRoutes(page);
    let capturedBody: Record<string, unknown> | null = null;
    page.on("request", (req) => {
      if (req.url().endsWith("/api/ping-desk") && req.method() === "POST") {
        capturedBody = JSON.parse(req.postData() || "{}") as Record<string, unknown>;
      }
    });

    await page.goto("/", { waitUntil: "domcontentloaded" });
    const shell = page.getByTestId("matej-os-shell");
    const appsNav = shell.getByRole("navigation", { name: /matejos applications/i });
    await appsNav.getByRole("button", { name: /ping my desk/i }).click();

    await shell.getByRole("button", { name: /ping matej's desk/i }).click();
    await expect(shell.getByText(/camera raised on matej’s desk in pula!/i)).toBeVisible();
    await expect(shell.getByRole("button", { name: /copy receipt link/i })).toBeVisible();
    await expect(shell.getByRole("button", { name: /motor cooling down/i })).toBeDisabled();

    expect(capturedBody).not.toBeNull();
    expect(capturedBody!["pingId"]).toBeUndefined();
    expect(typeof capturedBody!["traceId"]).toBe("string");
    expect(pageErrors).toEqual([]);
  });
});
