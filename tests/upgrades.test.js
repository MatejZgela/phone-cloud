import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { createApp } from "../server.js";
import { createFailoverHandler } from "../edge-failover/worker.js";

function inject(app, { method = "GET", url = "/", headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    socket.remoteAddress = "127.0.0.1";
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = { host: "127.0.0.1:3000" };
    for (const [k, v] of Object.entries(headers)) {
      req.headers[k.toLowerCase()] = v;
    }

    const res = new http.ServerResponse(req);
    const chunks = [];
    let settled = false;
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    const finalize = () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString("utf8");
      const outHeaders = {};
      for (const [k, v] of Object.entries(res.getHeaders())) {
        outHeaders[k.toLowerCase()] = v;
      }
      resolve({
        status: res.statusCode,
        headers: outHeaders,
        text: raw,
        json: () => JSON.parse(raw),
      });
    };

    res.write = (chunk, encoding, cb) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), encoding));
      }
      return origWrite(chunk, encoding, cb);
    };
    res.end = (chunk, encoding, cb) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), encoding));
      }
      const result = origEnd(chunk, encoding, cb);
      finalize();
      return result;
    };
    res.on("error", reject);

    if (body !== undefined) {
      const payload = typeof body === "string" ? body : JSON.stringify(body);
      req.headers["content-length"] = String(Buffer.byteLength(payload));
      req.push(payload);
    }
    req.push(null);
    app(req, res);
  });
}

describe("Hiring-Impact Upgrades (Backend + Worker)", () => {
  let ctx;
  let tmpPublic;
  let batteryState;
  const pingAlerts = [];
  const reportDigests = [];

  beforeEach(() => {
    pingAlerts.length = 0;
    reportDigests.length = 0;
    batteryState = {
      percentage: 80,
      temperature: 33.4,
      status: "CHARGING",
      plugged: "PLUGGED_AC",
      currentUa: 250000,
    };
    tmpPublic = fs.mkdtempSync(path.join(os.tmpdir(), "phone-cloud-up-"));
    fs.writeFileSync(
      path.join(tmpPublic, "index.html"),
      `<!doctype html><html><head><title>Default</title><meta name="description" content="d" /><link rel="canonical" href="https://matejzgela.from.hr/" /><meta property="og:title" content="Default" /><meta property="og:description" content="d" /><meta property="og:url" content="https://matejzgela.from.hr/" /><meta name="twitter:title" content="Default" /><meta name="twitter:description" content="d" /></head><body>SPA</body></html>`,
      "utf8",
    );

    ctx = createApp({
      dbPath: ":memory:",
      publicDir: tmpPublic,
      adminToken: "admin-secret",
      telegramPingToken: "bot1",
      telegramReportsToken: "bot2",
      telegramChatId: "chat-42",
      calWebhookSecret: "cal-secret",
      disableHistorySampler: true,
      getBatteryStatus: async () => ({ ...batteryState }),
      triggerCamera: async () => ({ amLaunchMs: 112, amConfirmed: true, currentDeltaMa: 185.2 }),
      sendPingAlert: async (text) => {
        pingAlerts.push(text);
        return { ok: true, messageId: 101 };
      },
      sendReportDigest: async (text) => {
        reportDigests.push(text);
        return true;
      },
    });
  });

  afterEach(() => {
    ctx?.close();
    if (tmpPublic) fs.rmSync(tmpPublic, { recursive: true, force: true });
  });

  it("serves zero-PII Ed25519 receipt at /api/receipt/:pingId verifiable with publicJwk", async () => {
    const ping = await inject(ctx.app, {
      method: "POST",
      url: "/api/ping-desk",
      headers: {
        "Content-Type": "application/json",
        "cf-ray": "999abc-FRA",
        "cf-ipcity": "London",
        "cf-ipcountry": "GB",
      },
      body: {
        sender: "Secret Recruiter Name",
        note: "Confidential hiring note",
        intent: "hiring",
        lens: "fde",
        briefCode: "acme-fde",
        pingId: "client-injected-id",
        traceId: "ephemeral-trace-1",
      },
    });
    assert.equal(ping.status, 200);
    const serverPingId = ping.json().pingId;
    assert.match(serverPingId, /^[0-9a-f]{16}$/);
    assert.notEqual(serverPingId, "client-injected-id");
    assert.match(pingAlerts[0], /London, GB/);
    assert.match(pingAlerts[0], /lens=fde/);
    assert.match(pingAlerts[0], /brief=acme-fde/);

    const receiptRes = await inject(ctx.app, {
      method: "GET",
      url: `/api/receipt/${serverPingId}`,
    });
    assert.equal(receiptRes.status, 200);
    const body = receiptRes.json();
    assert.equal(body.pingId, serverPingId);
    assert.equal(body.edgePop, "FRA");
    assert.equal(body.sender, undefined);
    assert.equal(body.note, undefined);
    assert.equal(body.ack_reply, undefined);
    assert.ok(!receiptRes.text.includes("Secret Recruiter Name"));
    assert.ok(!receiptRes.text.includes("Confidential hiring note"));
    assert.ok(!receiptRes.text.includes("client-injected-id"));
    assert.ok(!receiptRes.text.includes("ephemeral-trace-1"));

    const pub = crypto.createPublicKey({ key: body.publicJwk, format: "jwk" });
    const verified = crypto.verify(
      null,
      Buffer.from(body.receiptJson),
      pub,
      Buffer.from(body.signatureB64, "base64"),
    );
    assert.equal(verified, true);
  });

  it("handles Telegram /desk, /coding, /away, /quiet commands safely", async () => {
    const unauth = await ctx.handleTelegramUpdate({
      message: { from: { id: "evil" }, chat: { id: "chat-42" }, text: "/away" },
    });
    assert.equal(unauth.handled, false);

    const coding = await ctx.handleTelegramUpdate({
      message: { from: { id: "chat-42" }, chat: { id: "chat-42" }, text: "/coding" },
    });
    assert.equal(coding.handled, true);
    assert.equal(coding.deskStatus, "coding");

    const snap = await inject(ctx.app, { url: "/api/telemetry/snapshot" });
    assert.equal(snap.status, 200);
    assert.equal(snap.json().deskStatus, "coding");
  });

  it("detects Li-Ion UPS failover and recovery transitions on AC unplug", async () => {
    const first = await ctx.pollAndBroadcastTelemetry({ forceBattery: true });
    assert.equal(first.powerMode, "ac");

    batteryState = {
      percentage: 78,
      temperature: 32.8,
      status: "DISCHARGING",
      plugged: "UNPLUGGED",
      currentUa: -350000,
    };
    const ups = await ctx.pollAndBroadcastTelemetry({ forceBattery: true });
    assert.equal(ups.powerMode, "ups");
    assert.equal(ups.batteryPct, 78);
    assert.equal(ups.upsEstimateHours, undefined);

    const events = ctx.db.prepare("SELECT kind FROM boot_events ORDER BY id DESC LIMIT 1").get();
    assert.equal(events.kind, "power_failover");

    batteryState.plugged = "PLUGGED_AC";
    batteryState.status = "CHARGING";
    const back = await ctx.pollAndBroadcastTelemetry({ forceBattery: true });
    assert.equal(back.powerMode, "ac");
    assert.equal(back.upsEstimateHours, undefined);
  });

  it("manages /api/admin/briefs, injects OG tags + brief meta on /for/:code, and debounces Bot #2 radar", async () => {
    const create = await inject(ctx.app, {
      method: "POST",
      url: "/api/admin/briefs",
      headers: {
        Authorization: "Bearer admin-secret",
        "Content-Type": "application/json",
      },
      body: {
        code: "linear-fde",
        label: "Forward Deployed Review",
        roleLens: "fde",
        highlightProject: "crewsignum",
      },
    });
    assert.equal(create.status, 201);
    assert.equal(create.json().code, "linear-fde");

    // Bot preview does not fire radar alert
    const botView = await inject(ctx.app, {
      url: "/for/linear-fde",
      headers: { "User-Agent": "Slackbot-LinkExpanding 1.0" },
    });
    assert.equal(botView.status, 200);
    assert.match(botView.text, /Forward Deployed Review/);
    assert.match(botView.text, /phone-cloud-brief/);
    assert.equal(reportDigests.length, 0);

    // Human open fires alert once (debounced)
    const human1 = await inject(ctx.app, {
      url: "/for/linear-fde",
      headers: {
        "User-Agent": "Mozilla/5.0",
        "cf-ipcity": "Berlin",
        "cf-ipcountry": "DE",
      },
    });
    assert.equal(human1.status, 200);
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(reportDigests.length, 1);
    assert.match(reportDigests[0], /linear-fde/);
    assert.match(reportDigests[0], /Berlin, DE/);

    // Second open within 30m is debounced
    await inject(ctx.app, {
      url: "/for/linear-fde",
      headers: { "User-Agent": "Mozilla/5.0" },
    });
    assert.equal(reportDigests.length, 1);

    // Cal.com webhook logs anonymized booking attributed to brief_code
    const payload = JSON.stringify({
      triggerEvent: "BOOKING_CREATED",
      payload: {
        title: "15m Intro",
        metadata: { briefCode: "linear-fde" },
      },
    });
    const sig = crypto.createHmac("sha256", "cal-secret").update(payload).digest("hex");
    const hook = await inject(ctx.app, {
      method: "POST",
      url: "/api/webhooks/cal",
      headers: {
        "Content-Type": "application/json",
        "x-cal-signature-256": sig,
      },
      body: payload,
    });
    assert.equal(hook.status, 200);

    const list = await inject(ctx.app, {
      url: "/api/admin/briefs",
      headers: { Authorization: "Bearer admin-secret" },
    });
    assert.equal(list.status, 200);
    const brief = list.json().briefs.find((b) => b.code === "linear-fde");
    assert.equal(brief.visits30d, 3);
    assert.equal(brief.bookings30d, 1);
  });

  it("negotiates curl ANSI dossier vs browser HTML and serves live SVG telemetry badges", async () => {
    const ansi = await inject(ctx.app, {
      url: "/",
      headers: { "User-Agent": "curl/8.6.0", Accept: "*/*" },
    });
    assert.equal(ansi.status, 200);
    assert.match(String(ansi.headers["content-type"]), /text\/plain/);
    assert.match(String(ansi.headers.vary), /User-Agent/i);
    assert.match(ansi.text, /MATEJ ŽGELA/);
    assert.match(ansi.text, /api\/ping-desk/);

    const html = await inject(ctx.app, {
      url: "/",
      headers: { "User-Agent": "curl/8.6.0", Accept: "text/html" },
    });
    assert.equal(html.status, 200);
    assert.match(html.text, /<!doctype html>/i);

    const badge = await inject(ctx.app, { url: "/api/badge/status.svg" });
    assert.equal(badge.status, 200);
    assert.match(String(badge.headers["content-type"]), /image\/svg\+xml/);
    assert.match(badge.text, /MI 9T PULA/);
  });

  it("edge failover worker micro-caches /api/telemetry/snapshot and sets X-Edge-Failover-Armed", async () => {
    let originHits = 0;
    const store = new Map();
    const fakeCache = {
      async match(req) {
        return store.get(req.url)?.clone();
      },
      async put(req, res) {
        store.set(req.url, res.clone());
      },
    };
    const handler = createFailoverHandler({
      cacheImpl: fakeCache,
      fetchImpl: async (req) => {
        originHits += 1;
        const url = new URL(req.url);
        return new Response(JSON.stringify({ ok: true, path: url.pathname }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    });

    const r1 = await handler(new Request("https://matejzgela.from.hr/api/telemetry/snapshot"));
    const r2 = await handler(new Request("https://matejzgela.from.hr/api/telemetry/snapshot"));
    assert.equal(originHits, 1);
    assert.equal(r1.headers.get("X-Phone-Cloud-Cache"), "MISS");
    assert.equal(r2.headers.get("X-Phone-Cloud-Cache"), "HIT");
    assert.equal(r1.headers.get("X-Edge-Failover-Armed"), "true");

    const status = await handler(new Request("https://matejzgela.from.hr/api/ping-status"));
    assert.equal(status.headers.get("X-Edge-Failover-Armed"), "true");
  });
});
