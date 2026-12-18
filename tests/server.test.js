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

  const instance = createApp({
    dbPath: ":memory:",
    publicDir: tmpPublic,
    cooldownMs: 60000,
    retentionDays: 90,
    adminToken: "test-admin-secret-token",
    telegramPingToken: "bot1-token",
    telegramReportsToken: "bot2-token",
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
    ...overrides,
  });

  return {
    getCameraCalls: () => cameraCalls,
    pingAlerts,
    reportDigests,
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
    assert.match(third.json().error, /15 minutes/);
    assert.equal(third.json().retryAfterSec, undefined);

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
      assert.equal(failRes.json().detail, "am invocation failed");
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

  it("prunes analytics rows older than retentionDays while keeping recent rows", () => {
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

    const pruned = ctx.pruneAnalytics(90);
    assert.equal(pruned.deletedVisits, 1);
    assert.equal(pruned.deletedEvents, 1);
    assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM visits").get().c, 1);
    assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM events").get().c, 1);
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
        body: { sender: "Staff Eng", note: "Testing trace", pingId: "trace123456" },
      });

      assert.equal(pingRes.status, 200);
      const body = pingRes.json();
      assert.equal(body.ok, true);
      assert.equal(body.pingId, "trace123456");
      assert.equal(body.telegramSent, true);
      assert.deepEqual(
        body.trace.map((step) => step.stage),
        ["INTENT_SENT", "MOTOR_UP", "HOME_RETURN", "TELEGRAM_OK"],
      );

      const allSse = sseChunks.join("");
      assert.match(allSse, /event: ping_trace/);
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
        body: { sender: "Recruiter", pingId: "ackping001" },
      });
      assert.equal(pingRes.status, 200);

      // Unauthorized callback_query should be ignored
      const unauthResult = await ackCtx.handleTelegramUpdate({
        callback_query: {
          id: "cq-bad",
          from: { id: "999999" },
          message: { chat: { id: "chat-123" }, message_id: 4242 },
          data: "ack:ackping001:wave",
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
          data: "ack:ackping001:wave",
        },
      });
      assert.equal(presetResult.handled, true);
      assert.equal(presetResult.kind, "preset");
      assert.equal(callbackAnswers.length, 1);

      const rowAfterPreset = ackCtx.db
        .prepare("SELECT acked_at, ack_reply FROM pings WHERE ping_id = ?")
        .get("ackping001");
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
        .get("ackping001");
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
});
