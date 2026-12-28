import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { createApp } from "../server.js";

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

function readFirstSseChunk(app, url) {
  return new Promise((resolve) => {
    const socket = new PassThrough();
    socket.remoteAddress = "127.0.0.1";
    const req = new http.IncomingMessage(socket);
    req.method = "GET";
    req.url = url;
    req.headers = { host: "127.0.0.1:3000" };
    req.push(null);

    const res = new http.ServerResponse(req);
    const origWrite = res.write.bind(res);
    res.write = (chunk, encoding, cb) => {
      const text = Buffer.isBuffer(chunk)
        ? chunk.toString("utf8")
        : String(chunk || "");
      const ok = origWrite(chunk, encoding, cb);
      req.emit("close");
      res.end();
      resolve({
        status: res.statusCode,
        contentType: String(res.getHeader("content-type") || ""),
        chunk: text,
      });
      return ok;
    };

    app(req, res);
  });
}

function setupTestApp(overrides = {}) {
  const tmpPublic = fs.mkdtempSync(path.join(os.tmpdir(), "phone-cloud-pub-"));
  fs.writeFileSync(
    path.join(tmpPublic, "index.html"),
    "<!doctype html><html><body>Phone Cloud</body></html>",
    "utf8",
  );

  let cameraCalls = 0;
  const pingAlerts = [];
  const reportDigests = [];
  const bookingAlerts = [];

  const instance = createApp({
    dbPath: ":memory:",
    publicDir: tmpPublic,
    cooldownMs: 60000,
    retentionDays: 90,
    adminToken: "test-admin-secret-token",
    telegramPingToken: "bot1-token",
    telegramReportsToken: "bot2-token",
    telegramBookingsToken: "bot3-token",
    calWebhookSecret: "test-cal-webhook-secret",
    telegramChatId: "chat-123",
    getBatteryStatus: async () => ({
      percentage: 80,
      temperature: 31.5,
      status: "CHARGING",
    }),
    triggerCamera: async () => {
      cameraCalls += 1;
    },
    sendPingAlert: async (text) => {
      pingAlerts.push(text);
      return true;
    },
    sendReportDigest: async (text) => {
      reportDigests.push(text);
      return true;
    },
    sendBookingAlert: async (text) => {
      bookingAlerts.push(text);
      return true;
    },
    ...overrides,
  });

  return {
    getCameraCalls: () => cameraCalls,
    pingAlerts,
    reportDigests,
    bookingAlerts,
    ...instance,
    stop: () => {
      instance.close();
      fs.rmSync(tmpPublic, { recursive: true, force: true });
    },
  };
}

describe("Phone Cloud Backend", () => {
  let ctx;

  beforeEach(() => {
    ctx = setupTestApp();
  });

  afterEach(() => {
    if (ctx) ctx.stop();
  });

  it("streams valid SSE telemetry payloads from /api/telemetry", async () => {
    const sse = await readFirstSseChunk(ctx.app, "/api/telemetry");
    assert.equal(sse.status, 200);
    assert.match(sse.contentType, /text\/event-stream/);

    const match = sse.chunk.match(/^data: (.+)\n\n/m);
    assert.ok(match, `Expected SSE data frame, got: ${sse.chunk}`);

    const payload = JSON.parse(match[1]);
    assert.equal(payload.device, "Xiaomi Mi 9T (Snapdragon 730)");
    assert.equal(payload.batteryPct, 80);
    assert.equal(payload.batteryTempC, 31.5);
    assert.equal(payload.batteryStatus, "CHARGING");
    assert.equal(payload.totalPings, 0);
    assert.equal(payload.cooldownRemainingSec, 0);
  });

  it("handles /api/ping-desk 200, global 429 cooldown, per-IP 429 limit, and 500 errors with mocked camera", async () => {
    const first = await inject(ctx.app, {
      method: "POST",
      url: "/api/ping-desk",
      headers: { "Content-Type": "application/json" },
      body: { sender: "Recruiter", note: "Hello from test" },
    });
    assert.equal(first.status, 200);
    assert.equal(first.json().ok, true);
    assert.equal(ctx.getCameraCalls(), 1);
    assert.equal(ctx.pingAlerts.length, 1);
    assert.equal(ctx.reportDigests.length, 0);

    const second = await inject(ctx.app, {
      method: "POST",
      url: "/api/ping-desk",
      headers: { "Content-Type": "application/json" },
      body: {},
    });
    assert.equal(second.status, 429);
    assert.equal(second.json().error, "Hardware motor cooling down");
    assert.ok(second.json().retryAfterSec >= 1);

    const third = await inject(ctx.app, {
      method: "POST",
      url: "/api/ping-desk",
      headers: { "Content-Type": "application/json" },
      body: {},
    });
    assert.equal(third.status, 429);
    assert.equal(third.json().error, "Hardware motor cooling down");
    assert.ok(third.json().retryAfterSec >= 1);

    const ipLimitCtx = setupTestApp({ cooldownMs: 1, pingMaxPerWindow: 2 });
    try {
      const r1 = await inject(ipLimitCtx.app, {
        method: "POST",
        url: "/api/ping-desk",
        headers: { "Content-Type": "application/json" },
        body: {},
      });
      assert.equal(r1.status, 200);
      assert.equal(r1.json().ipQuota.limit, 2);
      assert.equal(r1.json().ipQuota.remaining, 1);
      assert.ok(r1.json().ipQuota.resetSec >= 1);
      await new Promise((resolve) => setTimeout(resolve, 10));

      const statusMid = await inject(ipLimitCtx.app, {
        method: "GET",
        url: "/api/ping-status",
      });
      assert.equal(statusMid.status, 200);
      assert.equal(statusMid.headers["cache-control"], "no-store");
      assert.equal(statusMid.json().limit, 2);
      assert.equal(statusMid.json().remaining, 1);
      assert.ok(statusMid.json().resetSec >= 1);

      const r2 = await inject(ipLimitCtx.app, {
        method: "POST",
        url: "/api/ping-desk",
        headers: { "Content-Type": "application/json" },
        body: {},
      });
      assert.equal(r2.status, 200);
      assert.equal(r2.json().ipQuota.remaining, 0);
      await new Promise((resolve) => setTimeout(resolve, 10));

      const r3 = await inject(ipLimitCtx.app, {
        method: "POST",
        url: "/api/ping-desk",
        headers: { "Content-Type": "application/json" },
        body: {},
      });
      assert.equal(r3.status, 429);
      assert.match(r3.json().error, /15 minutes/);
      assert.equal(r3.json().retryAfterSec, undefined);
      assert.equal(r3.json().ipQuota.limit, 2);
      assert.equal(r3.json().ipQuota.remaining, 0);
      assert.ok(r3.json().ipQuota.resetSec >= 1);
    } finally {
      ipLimitCtx.stop();
    }

    const failingCtx = setupTestApp({
      triggerCamera: async () => {
        throw new Error("am invocation failed");
      },
    });
    try {
      const failRes = await inject(failingCtx.app, {
        method: "POST",
        url: "/api/ping-desk",
        headers: { "Content-Type": "application/json" },
        body: {},
      });
      assert.equal(failRes.status, 500);
      assert.equal(failRes.json().error, "Hardware trigger failed");
      assert.equal(failRes.json().detail, undefined);
      assert.ok(!failRes.text.includes("am invocation failed"));
    } finally {
      failingCtx.stop();
    }
  });

  it("logs Tier-1 anonymous visits without cookies or storing raw IP addresses", async () => {
    const res = await inject(ctx.app, {
      method: "GET",
      url: "/?ref=linkedin&utm_source=feed",
      headers: {
        "cf-ipcountry": "HR",
        "cf-ipcity": "Pula",
        "cf-region": "Istria",
        "cf-timezone": "Europe/Zagreb",
        "user-agent": "Mozilla/5.0 (Linux; Android 15; Pixel 9) Mobile",
      },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers["set-cookie"], undefined);

    const rows = ctx.db.prepare("SELECT * FROM visits").all();
    assert.equal(rows.length, 1);
    const row = rows[0];
    assert.equal(row.country, "HR");
    assert.equal(row.city, "Pula");
    assert.equal(row.ref_param, "linkedin");
    assert.equal(row.utm_source, "feed");
    assert.equal(row.device_type, "mobile");
    assert.equal(row.returning_visitor_id, null);
    assert.ok(!JSON.stringify(row).includes("127.0.0.1"));
  });

  it("gates Tier-2 cookie and /api/event beacons strictly behind explicit consent", async () => {
    const ignored = await inject(ctx.app, {
      method: "POST",
      url: "/api/event",
      headers: { "Content-Type": "application/json" },
      body: { eventType: "cv_download", target: "/MatejZgela_CV.pdf" },
    });
    assert.equal(ignored.status, 204);
    assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM events").get().c, 0);

    const accept = await inject(ctx.app, {
      method: "POST",
      url: "/api/consent",
      headers: { "Content-Type": "application/json" },
      body: { consent: "accepted" },
    });
    assert.equal(accept.status, 200);
    const setCookie = String(accept.headers["set-cookie"] || "");
    assert.match(setCookie, /pc_vid=[^;]+/);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);

    const cookiePair = setCookie.split(";")[0];

    const logged = await inject(ctx.app, {
      method: "POST",
      url: "/api/event",
      headers: {
        "Content-Type": "text/plain",
        Cookie: cookiePair,
      },
      body: JSON.stringify({ eventType: "cv_download", target: "/MatejZgela_CV.pdf" }),
    });
    assert.equal(logged.status, 204);
    assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM events").get().c, 1);

    const decline = await inject(ctx.app, {
      method: "POST",
      url: "/api/consent",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookiePair,
      },
      body: { consent: "declined" },
    });
    assert.equal(decline.status, 200);
    assert.match(String(decline.headers["set-cookie"] || ""), /Max-Age=0/i);
  });

  it("prunes analytics rows older than retentionDays and scrubs old ping PII while keeping recent rows and total count", () => {
    ctx.db
      .prepare(
        `INSERT INTO visits (created_at, path, visitor_hash) VALUES
         (datetime('now', '-120 days'), '/', 'oldhash'),
         (datetime('now', '-5 days'), '/', 'newhash')`,
      )
      .run();
    ctx.db
      .prepare(
        `INSERT INTO events (created_at, visitor_id, visitor_hash, event_type, target) VALUES
         (datetime('now', '-95 days'), '11111111-1111-4111-8111-111111111111', 'oldhash', 'cv_download', 'cv'),
         (datetime('now', '-1 days'), '11111111-1111-4111-8111-111111111111', 'newhash', 'cv_download', 'cv')`,
      )
      .run();
    ctx.db
      .prepare(
        `INSERT INTO pings (created_at, sender, note, ack_reply, ping_id) VALUES
         (datetime('now', '-120 days'), 'Old Visitor', 'Old note', 'Old reply', 'oldping01'),
         (datetime('now', '-2 days'), 'Recent Visitor', 'Recent note', 'Recent reply', 'newping01')`,
      )
      .run();

    const pruned = ctx.pruneAnalytics(90);
    assert.equal(pruned.deletedVisits, 1);
    assert.equal(pruned.deletedEvents, 1);
    assert.equal(pruned.scrubbedPings, 1);
    assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM visits").get().c, 1);
    assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM events").get().c, 1);
    assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM pings").get().c, 2);

    const oldPing = ctx.db
      .prepare("SELECT sender, note, ack_reply FROM pings WHERE ping_id = ?")
      .get("oldping01");
    assert.equal(oldPing.sender, null);
    assert.equal(oldPing.note, null);
    assert.equal(oldPing.ack_reply, null);

    const newPing = ctx.db
      .prepare("SELECT sender, note, ack_reply FROM pings WHERE ping_id = ?")
      .get("newping01");
    assert.equal(newPing.sender, "Recent Visitor");
    assert.equal(newPing.note, "Recent note");
    assert.equal(newPing.ack_reply, "Recent reply");
  });

  it("protects /api/admin/* with Bearer token and dispatches digest only via Bot #2", async () => {
    const unauth = await inject(ctx.app, { url: "/api/admin/stats" });
    assert.equal(unauth.status, 401);

    const wrong = await inject(ctx.app, {
      url: "/api/admin/stats",
      headers: { Authorization: "Bearer wrong-token" },
    });
    assert.equal(wrong.status, 401);

    const statsRes = await inject(ctx.app, {
      url: "/api/admin/stats",
      headers: { Authorization: "Bearer test-admin-secret-token" },
    });
    assert.equal(statsRes.status, 200);
    assert.equal(statsRes.headers["cache-control"], "no-store");
    const stats = statsRes.json();
    assert.equal(stats.retentionDays, 90);
    assert.ok(stats.windows["24h"]);

    const digestRes = await inject(ctx.app, {
      method: "POST",
      url: "/api/admin/send-digest",
      headers: { Authorization: "Bearer test-admin-secret-token" },
    });
    assert.equal(digestRes.status, 200);
    assert.equal(ctx.reportDigests.length, 1);
    assert.equal(ctx.pingAlerts.length, 0);
  });

  it("streams live ping_trace SSE events and returns trace from /api/ping-desk", async () => {
    const sseSocket = new PassThrough();
    sseSocket.remoteAddress = "127.0.0.1";
    const sseReq = new http.IncomingMessage(sseSocket);
    sseReq.method = "GET";
    sseReq.url = "/api/telemetry";
    sseReq.headers = { host: "127.0.0.1:3000" };
    sseReq.push(null);

    const sseRes = new http.ServerResponse(sseReq);
    const sseChunks = [];
    sseRes.write = (chunk) => {
      sseChunks.push(Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk || ""));
      return true;
    };

    ctx.app(sseReq, sseRes);
    await new Promise((resolve) => setTimeout(resolve, 20));

    try {
      const pingRes = await inject(ctx.app, {
        method: "POST",
        url: "/api/ping-desk",
        headers: { "Content-Type": "application/json" },
        body: { sender: "Staff Eng", note: "Testing trace", traceId: "trace123456" },
      });

      assert.equal(pingRes.status, 200);
      const body = pingRes.json();
      assert.equal(body.ok, true);
      assert.match(body.pingId, /^[0-9a-f]{16}$/);
      assert.equal(body.trace[0].traceId, "trace123456");
      assert.equal(body.telegramSent, true);
      assert.deepEqual(
        body.trace.map((step) => step.stage),
        ["INTENT_SENT", "MOTOR_UP", "HOME_RETURN", "TELEGRAM_OK"],
      );

      await new Promise((resolve) => setTimeout(resolve, 15));
      const allSse = sseChunks.join("");
      assert.match(allSse, /event: ping_trace/);
      assert.match(allSse, /event: ping_quota/);
      assert.match(allSse, /"remaining":1/);
      assert.match(allSse, /"stage":"INTENT_SENT"/);
      assert.match(allSse, /"stage":"TELEGRAM_OK"/);
      assert.ok(!allSse.includes("Staff Eng"));
      assert.ok(!allSse.includes("Testing trace"));
    } finally {
      sseReq.emit("close");
      sseRes.end();
    }
  });

  it("handles authorized Telegram callback_query and reply_to_message acks while ignoring unauthorized ones", async () => {
    const callbackAnswers = [];
    const ackCtx = setupTestApp({
      sendPingAlert: async (text) => {
        return { ok: true, messageId: 4242, text };
      },
      answerCallbackQuery: async (id, text) => {
        callbackAnswers.push({ id, text });
        return true;
      },
    });

    const sseSocket = new PassThrough();
    sseSocket.remoteAddress = "127.0.0.1";
    const sseReq = new http.IncomingMessage(sseSocket);
    sseReq.method = "GET";
    sseReq.url = "/api/telemetry";
    sseReq.headers = { host: "127.0.0.1:3000" };
    sseReq.push(null);

    const sseRes = new http.ServerResponse(sseReq);
    const sseChunks = [];
    sseRes.write = (chunk) => {
      sseChunks.push(Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk || ""));
      return true;
    };
    ackCtx.app(sseReq, sseRes);
    await new Promise((resolve) => setTimeout(resolve, 20));

    try {
      const pingRes = await inject(ackCtx.app, {
        method: "POST",
        url: "/api/ping-desk",
        headers: { "Content-Type": "application/json" },
        body: { sender: "Recruiter" },
      });
      assert.equal(pingRes.status, 200);
      const serverPingId = pingRes.json().pingId;

      // Unauthorized callback_query should be ignored
      const unauthResult = await ackCtx.handleTelegramUpdate({
        callback_query: {
          id: "cq-bad",
          from: { id: "999999" },
          message: { chat: { id: "chat-123" }, message_id: 4242 },
          data: `ack:${serverPingId}:wave`,
        },
      });
      assert.equal(unauthResult.handled, false);
      assert.equal(callbackAnswers.length, 0);

      // Authorized inline button callback_query
      const presetResult = await ackCtx.handleTelegramUpdate({
        callback_query: {
          id: "cq-good",
          from: { id: "chat-123" },
          message: { chat: { id: "chat-123" }, message_id: 4242 },
          data: `ack:${serverPingId}:wave`,
        },
      });
      assert.equal(presetResult.handled, true);
      assert.equal(presetResult.kind, "preset");
      assert.equal(callbackAnswers.length, 1);

      const rowAfterPreset = ackCtx.db
        .prepare("SELECT acked_at, ack_reply FROM pings WHERE ping_id = ?")
        .get(serverPingId);
      assert.ok(rowAfterPreset.acked_at);
      assert.match(rowAfterPreset.ack_reply, /waved back from Pula/i);

      // Authorized swipe-reply text message
      const customResult = await ackCtx.handleTelegramUpdate({
        message: {
          from: { id: "chat-123" },
          chat: { id: "chat-123" },
          reply_to_message: { message_id: 4242 },
          text: "Saw your note, jumping on a call soon!",
        },
      });
      assert.equal(customResult.handled, true);
      assert.equal(customResult.kind, "custom");

      const rowAfterCustom = ackCtx.db
        .prepare("SELECT ack_reply FROM pings WHERE ping_id = ?")
        .get(serverPingId);
      assert.equal(rowAfterCustom.ack_reply, "Saw your note, jumping on a call soon!");

      const allSse = sseChunks.join("");
      assert.match(allSse, /event: ping_ack/);
      assert.match(allSse, /"kind":"preset"/);
      assert.match(allSse, /"kind":"custom"/);
      assert.match(allSse, /Saw your note, jumping on a call soon!/);
    } finally {
      sseReq.emit("close");
      sseRes.end();
      ackCtx.stop();
    }
  });

  it("shares a single battery poller across concurrent SSE clients and broadcasts global cameraBusy/cameraPhase", async () => {
    let batteryPolls = 0;
    const sharedCtx = setupTestApp({
      getBatteryStatus: async () => {
        batteryPolls += 1;
        return { percentage: 80, temperature: 32.0, status: "CHARGING" };
      },
    });

    const openClient = () => {
      const socket = new PassThrough();
      socket.remoteAddress = "127.0.0.1";
      const req = new http.IncomingMessage(socket);
      req.method = "GET";
      req.url = "/api/telemetry";
      req.headers = { host: "127.0.0.1:3000" };
      req.push(null);

      const res = new http.ServerResponse(req);
      const chunks = [];
      res.write = (chunk) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk || ""));
        return true;
      };
      sharedCtx.app(req, res);
      return { req, res, chunks };
    };

    const c1 = openClient();
    const c2 = openClient();
    const c3 = openClient();
    await new Promise((resolve) => setTimeout(resolve, 25));

    try {
      assert.equal(batteryPolls, 1);
      for (const client of [c1, c2, c3]) {
        const joined = client.chunks.join("");
        assert.match(joined, /"cameraBusy":false/);
        assert.match(joined, /"cameraPhase":"idle"/);
      }

      const pingRes = await inject(sharedCtx.app, {
        method: "POST",
        url: "/api/ping-desk",
        headers: { "Content-Type": "application/json" },
        body: { sender: "Visitor", pingId: "sharedsse01" },
      });
      assert.equal(pingRes.status, 200);
      await new Promise((resolve) => setTimeout(resolve, 15));

      for (const client of [c1, c2, c3]) {
        const joined = client.chunks.join("");
        assert.match(joined, /"cameraBusy":true/);
        assert.match(joined, /event: ping_trace/);
        assert.match(joined, /"totalPings":1/);
        assert.match(joined, /"cameraPhase":"idle"/);
      }
      assert.equal(batteryPolls, 1);
    } finally {
      for (const client of [c1, c2, c3]) {
        client.req.emit("close");
        client.res.end();
      }
      sharedCtx.stop();
    }
  });

  it("sets X-Robots-Tag: noindex, nofollow on /admin and /api/* routes, and leaves / indexable", async () => {
    const homeRes = await inject(ctx.app, { method: "GET", url: "/" });
    assert.equal(homeRes.status, 200);
    assert.equal(homeRes.headers["x-robots-tag"], undefined);

    const adminRes = await inject(ctx.app, { method: "GET", url: "/admin" });
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.headers["x-robots-tag"], "noindex, nofollow");

    const consentRes = await inject(ctx.app, {
      method: "POST",
      url: "/api/consent",
      headers: { "Content-Type": "application/json" },
      body: { consent: "declined" },
    });
    assert.equal(consentRes.status, 200);
    assert.equal(consentRes.headers["x-robots-tag"], "noindex, nofollow");

    const adminApiRes = await inject(ctx.app, {
      method: "GET",
      url: "/api/admin/stats",
      headers: { Authorization: "Bearer test-admin-secret-token" },
    });
    assert.equal(adminApiRes.status, 200);
    assert.equal(adminApiRes.headers["x-robots-tag"], "noindex, nofollow");
  });

  it("omits the X-Powered-By header on responses", async () => {
    const res = await inject(ctx.app, { method: "GET", url: "/" });
    assert.equal(res.status, 200);
    assert.equal(res.headers["x-powered-by"], undefined);
  });

  it("redirects www host permanently to the canonical apex host without logging duplicate visits", async () => {
    const homeRedirect = await inject(ctx.app, {
      method: "GET",
      url: "/?ref=linkedin",
      headers: { Host: "www.matejzgela.from.hr" },
    });
    assert.equal(homeRedirect.status, 301);
    assert.equal(
      homeRedirect.headers.location,
      "https://matejzgela.from.hr/?ref=linkedin",
    );
    assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM visits").get().c, 0);

    const llmsRedirect = await inject(ctx.app, {
      method: "GET",
      url: "/llms.txt",
      headers: { Host: "WWW.MATEJZGELA.FROM.HR:443" },
    });
    assert.equal(llmsRedirect.status, 301);
    assert.equal(
      llmsRedirect.headers.location,
      "https://matejzgela.from.hr/llms.txt",
    );

    const openRedirectGuard = await inject(ctx.app, {
      method: "GET",
      url: "//evil.com",
      headers: { Host: "www.matejzgela.from.hr" },
    });
    assert.equal(openRedirectGuard.status, 301);
    assert.equal(openRedirectGuard.headers.location, "https://matejzgela.from.hr/");

    const postRedirect = await inject(ctx.app, {
      method: "POST",
      url: "/api/consent",
      headers: {
        Host: "www.matejzgela.from.hr",
        "Content-Type": "application/json",
      },
      body: { consent: "declined" },
    });
    assert.equal(postRedirect.status, 308);
    assert.equal(
      postRedirect.headers.location,
      "https://matejzgela.from.hr/api/consent",
    );
  });

  it("classifies AI fetchers without 'bot' in user-agent as bot while keeping desktop browsers as desktop", async () => {
    const aiAgents = [
      "ChatGPT-User/1.0",
      "Claude-User/1.0",
      "Perplexity-User/1.0",
      "Google-Extended",
    ];
    for (const ua of aiAgents) {
      const res = await inject(ctx.app, {
        method: "GET",
        url: "/",
        headers: { "user-agent": ua },
      });
      assert.equal(res.status, 200);
    }

    const desktopRes = await inject(ctx.app, {
      method: "GET",
      url: "/",
      headers: {
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      },
    });
    assert.equal(desktopRes.status, 200);

    const rows = ctx.db
      .prepare("SELECT device_type FROM visits ORDER BY id ASC")
      .all()
      .map((r) => r.device_type);
    assert.deepEqual(rows, ["bot", "bot", "bot", "bot", "desktop"]);
  });

  it("enforces global SSE capacity limit and releases slots on client close", async () => {
    const capCtx = setupTestApp({ maxSseClients: 2, maxSsePerIp: 4 });

    const openSse = (ip = "203.0.113.10") => {
      const socket = new PassThrough();
      socket.remoteAddress = "127.0.0.1";
      const req = new http.IncomingMessage(socket);
      req.method = "GET";
      req.url = "/api/telemetry";
      req.headers = { host: "127.0.0.1:3000", "cf-connecting-ip": ip };
      req.push(null);

      const res = new http.ServerResponse(req);
      let ended = false;
      const chunks = [];
      const origWrite = res.write.bind(res);
      const origEnd = res.end.bind(res);
      res.write = (chunk, encoding, cb) => {
        if (chunk) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk));
        }
        return origWrite(chunk, encoding, cb);
      };
      res.end = (chunk, encoding, cb) => {
        if (chunk) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk));
        }
        ended = true;
        return origEnd(chunk, encoding, cb);
      };

      capCtx.app(req, res);
      return { req, res, chunks, isEnded: () => ended };
    };

    const c1 = openSse("203.0.113.1");
    const c2 = openSse("203.0.113.2");
    await new Promise((resolve) => setTimeout(resolve, 15));

    try {
      const c3 = openSse("203.0.113.3");
      await new Promise((resolve) => setTimeout(resolve, 15));
      assert.equal(c3.res.statusCode, 503);
      assert.equal(c3.isEnded(), true);
      assert.match(c3.chunks.join(""), /capacity reached/i);

      c1.req.emit("close");
      c1.res.end();
      await new Promise((resolve) => setTimeout(resolve, 10));

      const c4 = openSse("203.0.113.4");
      await new Promise((resolve) => setTimeout(resolve, 15));
      assert.equal(c4.res.statusCode, 200);
      c4.req.emit("close");
      c4.res.end();
    } finally {
      c1.req.emit("close");
      c1.res.end();
      c2.req.emit("close");
      c2.res.end();
      capCtx.stop();
    }
  });

  it("enforces per-IP SSE connection limit keyed on CF-Connecting-IP", async () => {
    const ipCtx = setupTestApp({ maxSseClients: 10, maxSsePerIp: 2 });

    const openSse = (ip) => {
      const socket = new PassThrough();
      socket.remoteAddress = "127.0.0.1";
      const req = new http.IncomingMessage(socket);
      req.method = "GET";
      req.url = "/api/telemetry";
      req.headers = { host: "127.0.0.1:3000", "cf-connecting-ip": ip };
      req.push(null);

      const res = new http.ServerResponse(req);
      const chunks = [];
      const origWrite = res.write.bind(res);
      const origEnd = res.end.bind(res);
      res.write = (chunk, encoding, cb) => {
        if (chunk) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk));
        }
        return origWrite(chunk, encoding, cb);
      };
      res.end = (chunk, encoding, cb) => {
        if (chunk) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk));
        }
        return origEnd(chunk, encoding, cb);
      };

      ipCtx.app(req, res);
      return { req, res, chunks };
    };

    const a1 = openSse("198.51.100.1");
    const a2 = openSse("198.51.100.1");
    await new Promise((resolve) => setTimeout(resolve, 15));

    try {
      const a3 = openSse("198.51.100.1");
      await new Promise((resolve) => setTimeout(resolve, 15));
      assert.equal(a3.res.statusCode, 429);
      assert.match(a3.chunks.join(""), /too many concurrent telemetry streams/i);

      const b1 = openSse("198.51.100.2");
      await new Promise((resolve) => setTimeout(resolve, 15));
      assert.equal(b1.res.statusCode, 200);
      b1.req.emit("close");
      b1.res.end();
    } finally {
      a1.req.emit("close");
      a1.res.end();
      a2.req.emit("close");
      a2.res.end();
      ipCtx.stop();
    }
  });

  it("keys visitor hashes and ping rate limits explicitly on CF-Connecting-IP", async () => {
    const cfCtx = setupTestApp({ cooldownMs: 1, pingMaxPerWindow: 1 });
    try {
      await inject(cfCtx.app, {
        method: "GET",
        url: "/",
        headers: { "CF-Connecting-IP": "198.51.100.10", "User-Agent": "TestBrowser/1.0" },
      });
      await inject(cfCtx.app, {
        method: "GET",
        url: "/",
        headers: { "CF-Connecting-IP": "198.51.100.20", "User-Agent": "TestBrowser/1.0" },
      });

      const hashes = cfCtx.db
        .prepare("SELECT visitor_hash FROM visits ORDER BY id ASC")
        .all()
        .map((r) => r.visitor_hash);
      assert.equal(hashes.length, 2);
      assert.notEqual(hashes[0], hashes[1]);

      const pingA1 = await inject(cfCtx.app, {
        method: "POST",
        url: "/api/ping-desk",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.10" },
        body: {},
      });
      assert.equal(pingA1.status, 200);

      await new Promise((resolve) => setTimeout(resolve, 10));

      const pingA2 = await inject(cfCtx.app, {
        method: "POST",
        url: "/api/ping-desk",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.10" },
        body: {},
      });
      assert.equal(pingA2.status, 429);
      assert.equal(pingA2.json().retryAfterSec, undefined);

      const pingB1 = await inject(cfCtx.app, {
        method: "POST",
        url: "/api/ping-desk",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.20" },
        body: {},
      });
      assert.equal(pingB1.status, 200);
    } finally {
      cfCtx.stop();
    }
  });

  it("discards previous UTC-day salts immediately on prune and rollover while keeping today's salt", () => {
    const today = new Date().toISOString().slice(0, 10);
    ctx.db
      .prepare(
        `INSERT INTO daily_salts (day, salt) VALUES
         (date('now', '-1 day'), 'yesterdaysalt'),
         (?, 'todaysalt')`,
      )
      .run(today);
    ctx.db
      .prepare(
        `INSERT INTO visits (created_at, path, visitor_hash) VALUES
         (datetime('now', '-5 days'), '/', 'recentvisit')`,
      )
      .run();
    ctx.db
      .prepare(
        `INSERT INTO events (created_at, visitor_id, visitor_hash, event_type, target) VALUES
         (datetime('now', '-5 days'), '11111111-1111-4111-8111-111111111111', 'recentvisit', 'cv_download', 'cv')`,
      )
      .run();

    const pruned = ctx.pruneAnalytics(90);
    assert.equal(pruned.deletedSalts, 1);
    assert.equal(pruned.deletedVisits, 0);
    assert.equal(pruned.deletedEvents, 0);
    assert.equal(pruned.scrubbedPings, 0);

    const remainingSalts = ctx.db
      .prepare("SELECT day FROM daily_salts")
      .all()
      .map((r) => r.day);
    assert.deepEqual(remainingSalts, [today]);

    // Also verify getDailySalt rollover discards stale salts immediately
    ctx.db
      .prepare("DELETE FROM daily_salts")
      .run();
    ctx.db
      .prepare("INSERT INTO daily_salts (day, salt) VALUES ('2020-01-01', 'verystale')")
      .run();
    // Trigger rollover via a visit request
    return inject(ctx.app, { method: "GET", url: "/" }).then((res) => {
      assert.equal(res.status, 200);
      const afterRollover = ctx.db
        .prepare("SELECT day FROM daily_salts")
        .all()
        .map((r) => r.day);
      assert.deepEqual(afterRollover, [today]);
    });
  });

  it("sets baseline security headers on / and /api/* and HSTS only over HTTPS", async () => {
    const httpHome = await inject(ctx.app, { method: "GET", url: "/" });
    assert.equal(httpHome.status, 200);
    assert.equal(httpHome.headers["x-content-type-options"], "nosniff");
    assert.equal(httpHome.headers["referrer-policy"], "strict-origin-when-cross-origin");
    assert.equal(httpHome.headers["x-frame-options"], "DENY");
    assert.match(httpHome.headers["permissions-policy"], /camera=\(\)/);
    assert.equal(httpHome.headers["cross-origin-opener-policy"], "same-origin");
    assert.match(httpHome.headers["content-security-policy"], /default-src 'self'/);
    assert.match(httpHome.headers["content-security-policy"], /script-src 'self'/);
    assert.equal(httpHome.headers["strict-transport-security"], undefined);

    const httpsApi = await inject(ctx.app, {
      method: "POST",
      url: "/api/consent",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-Proto": "https",
      },
      body: { consent: "declined" },
    });
    assert.equal(httpsApi.status, 200);
    assert.equal(httpsApi.headers["x-content-type-options"], "nosniff");
    assert.equal(httpsApi.headers["x-frame-options"], "DENY");
    assert.match(httpsApi.headers["content-security-policy"], /frame-ancestors 'none'/);
    assert.equal(
      httpsApi.headers["strict-transport-security"],
      "max-age=31536000; includeSubDomains",
    );
  });

  it("exposes memTotalGb, Server-Timing, /api/xray, /api/telemetry/snapshot, and immutable /assets caching", async () => {
    const tmpPub = fs.mkdtempSync(path.join(os.tmpdir(), "phone-cloud-cache-"));
    fs.mkdirSync(path.join(tmpPub, "assets"), { recursive: true });
    fs.writeFileSync(path.join(tmpPub, "index.html"), "<html>ok</html>");
    fs.writeFileSync(path.join(tmpPub, "assets", "app-abc123.js"), "console.log(1);");
    const c = setupTestApp({ publicDir: tmpPub, disableHistorySampler: true });
    try {
      const assetRes = await inject(c.app, { method: "GET", url: "/assets/app-abc123.js" });
      assert.equal(assetRes.status, 200);
      assert.match(String(assetRes.headers["cache-control"] || ""), /immutable/i);

      const xrayRes = await inject(c.app, {
        method: "GET",
        url: "/api/xray",
        headers: { "cf-ray": "9123456789abcdef-LHR" },
      });
      assert.equal(xrayRes.status, 200);
      assert.equal(xrayRes.headers["x-mi9t-node"], "sd730-pula");
      assert.equal(xrayRes.headers["x-cf-edge-pop"], "LHR");
      assert.match(String(xrayRes.headers["server-timing"] || ""), /db;dur=/);
      assert.match(String(xrayRes.headers["server-timing"] || ""), /total;dur=/);
      const xray = xrayRes.json();
      assert.equal(xray.edgePop, "LHR");
      assert.ok(xray.sqlitePages >= 1);

      const snapRes = await inject(c.app, { method: "GET", url: "/api/telemetry/snapshot" });
      assert.equal(snapRes.status, 200);
      assert.match(String(snapRes.headers["cache-control"] || ""), /max-age=5/);
      const snap = snapRes.json();
      assert.equal(snap.mode, "snapshot");
      assert.ok(snap.memTotalGb > 0);
    } finally {
      c.stop();
      fs.rmSync(tmpPub, { recursive: true, force: true });
    }
  });

  it("signs Ed25519 receipts, serves public JWK, omits PII from ledger, and supports booking CTA + [HIRING] intent", async () => {
    const sentAlerts = [];
    const cryptoCtx = setupTestApp({
      bookingUrl: "https://cal.com/matej-zgela/15min",
      disableHistorySampler: true,
      sendPingAlert: async (text, meta) => {
        sentAlerts.push({ text, meta });
        return { ok: true, messageId: 9001 };
      },
    });
    try {
      const pingRes = await inject(cryptoCtx.app, {
        method: "POST",
        url: "/api/ping-desk",
        headers: {
          "Content-Type": "application/json",
          "cf-ray": "123456-FRA",
        },
        body: {
          sender: "Secret Recruiter",
          note: "Confidential phone",
          intent: "hiring",
        },
      });
      assert.equal(pingRes.status, 200);
      const body = pingRes.json();
      assert.ok(body.entryHash);
      assert.ok(body.signatureB64);
      assert.equal(sentAlerts[0].text.startsWith("[HIRING] "), true);
      assert.equal(sentAlerts[0].meta.replyMarkup.inline_keyboard.length, 2);

      // Telegram booking callback emits server-hardcoded ctaUrl + sanitized publicReply
      const bookRes = await cryptoCtx.handleTelegramUpdate({
        callback_query: {
          id: "cq-book",
          from: { id: "chat-123" },
          message: { chat: { id: "chat-123" }, message_id: 9001 },
          data: `ack:${body.pingId}:book`,
        },
      });
      assert.equal(bookRes.handled, true);
      assert.equal(bookRes.presetKey, "book");

      const jwkRes = await inject(cryptoCtx.app, {
        method: "GET",
        url: "/.well-known/phone-cloud-pubkey.jwk",
      });
      assert.equal(jwkRes.status, 200);
      const jwk = jwkRes.json();
      assert.equal(jwk.kty, "OKP");
      assert.equal(jwk.crv, "Ed25519");

      const ledgerRes = await inject(cryptoCtx.app, {
        method: "GET",
        url: "/api/ledger/recent",
      });
      assert.equal(ledgerRes.status, 200);
      const ledgerText = ledgerRes.text;
      assert.ok(!ledgerText.includes("Secret Recruiter"));
      assert.ok(!ledgerText.includes("Confidential phone"));
      const ledger = ledgerRes.json();
      assert.equal(ledger.entries.length, 1);
      assert.equal(ledger.entries[0].edgePop, "FRA");
      assert.ok(ledger.entries[0].ackSignatureB64);

      const nodeCrypto = await import("node:crypto");
      const pubKey = nodeCrypto.createPublicKey({ key: jwk, format: "jwk" });
      const verified = nodeCrypto.verify(
        null,
        Buffer.from(ledger.entries[0].receiptJson),
        pubKey,
        Buffer.from(ledger.entries[0].signatureB64, "base64"),
      );
      assert.equal(verified, true);
    } finally {
      cryptoCtx.stop();
    }
  });

  it("flushes telemetry_samples, records boot_events, and serves /api/telemetry/history", async () => {
    const histCtx = setupTestApp({ disableHistorySampler: true });
    try {
      histCtx.recordTelemetrySample({
        loadAvg1m: 0.42,
        memUsedPct: 48,
        batteryPct: 80,
        batteryTempC: 33.2,
      });
      const flushed = histCtx.flushTelemetrySamples();
      assert.equal(flushed, 1);

      const histRes = await inject(histCtx.app, {
        method: "GET",
        url: "/api/telemetry/history?window=24h",
      });
      assert.equal(histRes.status, 200);
      const hist = histRes.json();
      assert.equal(hist.window, "24h");
      assert.equal(hist.samples.length, 1);
      assert.equal(hist.samples[0].loadAvg1m, 0.42);
      assert.ok(hist.bootEvents.length >= 1);
    } finally {
      histCtx.stop();
    }
  });

  it("emits initial ping_quota SSE event on connect and broadcasts updated quota only to the same IP", async () => {
    const quotaCtx = setupTestApp({ cooldownMs: 1, pingMaxPerWindow: 2 });

    const openSse = (ip) => {
      const socket = new PassThrough();
      socket.remoteAddress = "127.0.0.1";
      const req = new http.IncomingMessage(socket);
      req.method = "GET";
      req.url = "/api/telemetry";
      req.headers = { host: "127.0.0.1:3000", "cf-connecting-ip": ip };
      req.push(null);

      const res = new http.ServerResponse(req);
      const chunks = [];
      res.write = (chunk) => {
        if (chunk) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk));
        }
        return true;
      };
      quotaCtx.app(req, res);
      return { req, res, chunks };
    };

    const clientA = openSse("203.0.113.50");
    const clientB = openSse("203.0.113.60");
    await new Promise((resolve) => setTimeout(resolve, 25));

    try {
      assert.match(clientA.chunks.join(""), /event: ping_quota\ndata: \{"limit":2,"remaining":2,"resetSec":0\}/);
      assert.match(clientB.chunks.join(""), /event: ping_quota\ndata: \{"limit":2,"remaining":2,"resetSec":0\}/);

      const pingRes = await inject(quotaCtx.app, {
        method: "POST",
        url: "/api/ping-desk",
        headers: {
          "Content-Type": "application/json",
          "cf-connecting-ip": "203.0.113.50",
        },
        body: {},
      });
      assert.equal(pingRes.status, 200);
      await new Promise((resolve) => setTimeout(resolve, 20));

      assert.match(clientA.chunks.join(""), /"remaining":1/);
      assert.doesNotMatch(clientB.chunks.join(""), /"remaining":1/);
    } finally {
      clientA.req.emit("close");
      clientA.res.end();
      clientB.req.emit("close");
      clientB.res.end();
      quotaCtx.stop();
    }
  });

  it("fails closed (503) on /api/webhooks/cal when CAL_WEBHOOK_SECRET is unset", async () => {
    const uncfgCtx = setupTestApp({ calWebhookSecret: "" });
    try {
      const res = await inject(uncfgCtx.app, {
        method: "POST",
        url: "/api/webhooks/cal",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ triggerEvent: "PING" }),
      });
      assert.equal(res.status, 503);
      assert.equal(res.headers["cache-control"], "no-store");
      assert.equal(uncfgCtx.bookingAlerts.length, 0);
    } finally {
      uncfgCtx.stop();
    }
  });

  it("rejects missing or invalid X-Cal-Signature-256 on /api/webhooks/cal with 401", async () => {
    const rawBody = JSON.stringify({ triggerEvent: "PING" });
    const missing = await inject(ctx.app, {
      method: "POST",
      url: "/api/webhooks/cal",
      headers: { "Content-Type": "application/json" },
      body: rawBody,
    });
    assert.equal(missing.status, 401);

    const nodeCrypto = await import("node:crypto");
    const wrongSig = nodeCrypto
      .createHmac("sha256", "wrong-secret")
      .update(rawBody)
      .digest("hex");
    const invalid = await inject(ctx.app, {
      method: "POST",
      url: "/api/webhooks/cal",
      headers: {
        "Content-Type": "application/json",
        "X-Cal-Signature-256": wrongSig,
      },
      body: rawBody,
    });
    assert.equal(invalid.status, 401);
    assert.equal(ctx.bookingAlerts.length, 0);
  });

  it("verifies HMAC-SHA256 signatures and routes Cal.com events solely to Bot #3 without storing PII", async () => {
    const nodeCrypto = await import("node:crypto");
    const sign = (raw) =>
      nodeCrypto
        .createHmac("sha256", "test-cal-webhook-secret")
        .update(raw)
        .digest("hex");

    // 1. PING event
    const pingBody = JSON.stringify({ triggerEvent: "PING" });
    const pingRes = await inject(ctx.app, {
      method: "POST",
      url: "/api/webhooks/cal",
      headers: {
        "Content-Type": "application/json",
        "X-Cal-Signature-256": sign(pingBody),
      },
      body: pingBody,
    });
    assert.equal(pingRes.status, 200);
    assert.deepEqual(pingRes.json(), { ok: true, event: "PING", notified: true });
    assert.match(ctx.bookingAlerts[0], /Bookings Mi9T bot is live/i);

    // 2. BOOKING_CREATED event (raw hex signature)
    const createdBody = JSON.stringify({
      triggerEvent: "BOOKING_CREATED",
      payload: {
        title: "15 Min Intro between Matej and Ana",
        startTime: "2026-12-23T14:00:00.000Z",
        attendees: [{ name: "Ana Kovac", email: "ana@example.com" }],
        additionalNotes: "Senior Frontend role discussion",
        metadata: { videoCallUrl: "https://app.cal.com/video/abc123" },
      },
    });
    const createdRes = await inject(ctx.app, {
      method: "POST",
      url: "/api/webhooks/cal",
      headers: {
        "Content-Type": "application/json",
        "X-Cal-Signature-256": sign(createdBody),
      },
      body: createdBody,
    });
    assert.equal(createdRes.status, 200);
    assert.equal(createdRes.json().notified, true);
    assert.match(ctx.bookingAlerts[1], /New Cal\.com Booking/);
    assert.match(ctx.bookingAlerts[1], /Ana Kovac <ana@example\.com>/);
    assert.match(ctx.bookingAlerts[1], /Senior Frontend role discussion/);
    assert.match(ctx.bookingAlerts[1], /https:\/\/app\.cal\.com\/video\/abc123/);

    // 3. BOOKING_CANCELLED event (optional sha256= prefix)
    const cancelBody = JSON.stringify({
      triggerEvent: "BOOKING_CANCELLED",
      payload: {
        title: "15 Min Intro between Matej and Ana",
        startTime: "2026-12-23T14:00:00.000Z",
        attendees: [{ name: "Ana Kovac", email: "ana@example.com" }],
        cancellationReason: "Need to reschedule",
      },
    });
    const cancelRes = await inject(ctx.app, {
      method: "POST",
      url: "/api/webhooks/cal",
      headers: {
        "Content-Type": "application/json",
        "X-Cal-Signature-256": `sha256=${sign(cancelBody)}`,
      },
      body: cancelBody,
    });
    assert.equal(cancelRes.status, 200);
    assert.match(ctx.bookingAlerts[2], /Cal\.com Booking Cancelled/);
    assert.match(ctx.bookingAlerts[2], /Need to reschedule/);

    // Strictly routed to Bot #3 only, zero camera actuations, zero PII in SQLite
    assert.equal(ctx.bookingAlerts.length, 3);
    assert.equal(ctx.pingAlerts.length, 0);
    assert.equal(ctx.reportDigests.length, 0);
    assert.equal(ctx.getCameraCalls(), 0);
    assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM pings").get().c, 0);
    assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM visits").get().c, 0);
    assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM events").get().c, 0);
  });

  it("rejects non-JSON and cross-origin POST /api/ping-desk requests without actuating the camera", async () => {
    const formRes = await inject(ctx.app, {
      method: "POST",
      url: "/api/ping-desk",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "sender=Attacker&note=CSRF",
    });
    assert.equal(formRes.status, 415);

    const textRes = await inject(ctx.app, {
      method: "POST",
      url: "/api/ping-desk",
      headers: { "Content-Type": "text/plain" },
      body: "hello",
    });
    assert.equal(textRes.status, 415);

    const evilOriginRes = await inject(ctx.app, {
      method: "POST",
      url: "/api/ping-desk",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil.example",
      },
      body: { sender: "Evil" },
    });
    assert.equal(evilOriginRes.status, 403);

    const crossSiteRes = await inject(ctx.app, {
      method: "POST",
      url: "/api/ping-desk",
      headers: {
        "Content-Type": "application/json",
        "Sec-Fetch-Site": "cross-site",
      },
      body: { sender: "Cross" },
    });
    assert.equal(crossSiteRes.status, 403);
    assert.equal(ctx.getCameraCalls(), 0);

    const sameOriginRes = await inject(ctx.app, {
      method: "POST",
      url: "/api/ping-desk",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://matejzgela.from.hr",
        "Sec-Fetch-Site": "same-origin",
      },
      body: { sender: "Legit" },
    });
    assert.equal(sameOriginRes.status, 200);
    assert.equal(ctx.getCameraCalls(), 1);
  });

  it("keys IPv6 rate limits by /64 subnet so address rotation cannot bypass the limit", async () => {
    const fastCtx = setupTestApp({ cooldownMs: 1 });
    try {
      const wait = () => new Promise((r) => setTimeout(r, 10));

      const r1 = await inject(fastCtx.app, {
        method: "POST",
        url: "/api/ping-desk",
        headers: {
          "Content-Type": "application/json",
          "cf-connecting-ip": "2001:db8:abcd:1234::1",
        },
        body: { sender: "V6-1" },
      });
      assert.equal(r1.status, 200);
      await wait();

      const r2 = await inject(fastCtx.app, {
        method: "POST",
        url: "/api/ping-desk",
        headers: {
          "Content-Type": "application/json",
          "cf-connecting-ip": "2001:db8:abcd:1234::2",
        },
        body: { sender: "V6-2" },
      });
      assert.equal(r2.status, 200);
      await wait();

      const r3 = await inject(fastCtx.app, {
        method: "POST",
        url: "/api/ping-desk",
        headers: {
          "Content-Type": "application/json",
          "cf-connecting-ip": "2001:db8:abcd:1234::99",
        },
        body: { sender: "V6-3" },
      });
      assert.equal(r3.status, 429);
      assert.equal(r3.json().retryAfterSec, undefined);
      assert.equal(fastCtx.getCameraCalls(), 2);
    } finally {
      fastCtx.stop();
    }
  });

  it("enforces the global dailyPingCap without setting retryAfterSec", async () => {
    const capCtx = setupTestApp({
      cooldownMs: 1,
      pingMaxPerWindow: 10,
      dailyPingCap: 2,
    });
    try {
      const wait = () => new Promise((r) => setTimeout(r, 10));

      const p1 = await inject(capCtx.app, {
        method: "POST",
        url: "/api/ping-desk",
        headers: { "Content-Type": "application/json", "cf-connecting-ip": "198.51.100.1" },
        body: { sender: "A" },
      });
      assert.equal(p1.status, 200);
      await wait();

      const p2 = await inject(capCtx.app, {
        method: "POST",
        url: "/api/ping-desk",
        headers: { "Content-Type": "application/json", "cf-connecting-ip": "198.51.100.2" },
        body: { sender: "B" },
      });
      assert.equal(p2.status, 200);
      await wait();

      const p3 = await inject(capCtx.app, {
        method: "POST",
        url: "/api/ping-desk",
        headers: { "Content-Type": "application/json", "cf-connecting-ip": "198.51.100.3" },
        body: { sender: "C" },
      });
      assert.equal(p3.status, 429);
      const body = p3.json();
      assert.equal(body.dailyCapReached, true);
      assert.equal(body.retryAfterSec, undefined);
      assert.equal(capCtx.getCameraCalls(), 2);
    } finally {
      capCtx.stop();
    }
  });

  it("always generates unique pingIds server-side and keeps traceId out of the signed receipt", async () => {
    const idCtx = setupTestApp({ cooldownMs: 1 });
    try {
      const r1 = await inject(idCtx.app, {
        method: "POST",
        url: "/api/ping-desk",
        headers: { "Content-Type": "application/json", "cf-connecting-ip": "203.0.113.1" },
        body: {
          sender: "Tester",
          pingId: "evil-custom-id",
          traceId: "client-trace-abc",
        },
      });
      assert.equal(r1.status, 200);
      const b1 = r1.json();
      assert.match(b1.pingId, /^[0-9a-f]{16}$/);
      assert.notEqual(b1.pingId, "evil-custom-id");
      assert.ok(!b1.receiptJson.includes("evil-custom-id"));
      assert.ok(!b1.receiptJson.includes("client-trace-abc"));
      assert.equal(b1.trace[0].traceId, "client-trace-abc");
      assert.equal(b1.trace[0].pingId, b1.pingId);

      await new Promise((r) => setTimeout(r, 10));

      const r2 = await inject(idCtx.app, {
        method: "POST",
        url: "/api/ping-desk",
        headers: { "Content-Type": "application/json", "cf-connecting-ip": "203.0.113.2" },
        body: {
          sender: "Tester 2",
          pingId: "evil-custom-id",
        },
      });
      assert.equal(r2.status, 200);
      assert.notEqual(r2.json().pingId, b1.pingId);
    } finally {
      idCtx.stop();
    }
  });
});
