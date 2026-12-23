import "dotenv/config";
import * as Sentry from "@sentry/node";
import express from "express";
import { rateLimit } from "express-rate-limit";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { monitorEventLoopDelay, performance } from "node:perf_hooks";
import v8 from "node:v8";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";

const execFileAsync = promisify(execFile);

const ALLOWED_EVENTS = new Set([
  "cv_download",
  "project_click",
  "external_link",
  "scroll_depth",
]);

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function sanitizeText(value, maxLen) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

function parseCookies(cookieHeader) {
  const map = new Map();
  if (typeof cookieHeader !== "string" || !cookieHeader) return map;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      map.set(key, decodeURIComponent(val));
    } catch {
      map.set(key, val);
    }
  }
  return map;
}

function classifyDevice(userAgent) {
  const ua = (userAgent || "").toLowerCase();
  if (!ua) return "desktop";
  if (
    /bot|crawler|spider|slurp|bingpreview|curl|wget|headless|lighthouse|chatgpt-user|claude-user|perplexity-user|mistralai-user|anthropic-ai|google-extended|googleother|google-inspectiontool|meta-externalagent|meta-externalfetcher|facebookexternalhit/.test(
      ua,
    )
  ) {
    return "bot";
  }
  if (/mobi|android|iphone|ipad|ipod/.test(ua)) {
    return "mobile";
  }
  return "desktop";
}

function timingSafeTokenMatch(candidate, expected) {
  if (!candidate || !expected) return false;
  const a = crypto.createHash("sha256").update(candidate).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function isHttpsRequest(req) {
  const forwarded = req.get("x-forwarded-proto");
  const proto = forwarded ? forwarded.split(",")[0]?.trim().toLowerCase() : "";
  return Boolean(req.secure || proto === "https");
}

function formatCookie(name, value, maxAgeSec, secure) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    `Max-Age=${maxAgeSec}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

function getUtcDayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function getZonedDateHour(date, timeZone) {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hour12: false,
    }).formatToParts(date);
    const get = (type) => parts.find((p) => p.type === type)?.value || "";
    const dayKey = `${get("year")}-${get("month")}-${get("day")}`;
    const hour = Number(get("hour"));
    return { dayKey, hour: Number.isFinite(hour) ? hour : date.getHours() };
  } catch {
    return { dayKey: getUtcDayKey(date), hour: date.getHours() };
  }
}

function sanitizeHttpsUrl(value) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" ? parsed.toString() : "";
  } catch {
    return "";
  }
}

function extractEdgePop(req) {
  const cfRay = req.get("cf-ray");
  if (typeof cfRay !== "string") return "LOCAL";
  const match = cfRay.trim().match(/-([A-Za-z]{3})$/);
  return match ? match[1].toUpperCase() : "LOCAL";
}

function canonicalizeJson(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalizeJson(item)).join(",")}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${canonicalizeJson(value[key])}`)
    .join(",")}}`;
}

function loadOrCreateSigningKeyPair(signingKeyPath, isMemoryDb) {
  if (isMemoryDb || signingKeyPath === ":memory:") {
    const pair = crypto.generateKeyPairSync("ed25519");
    const publicJwk = pair.publicKey.export({ format: "jwk" });
    const pubkeyFingerprint = crypto
      .createHash("sha256")
      .update(canonicalizeJson(publicJwk))
      .digest("hex")
      .slice(0, 16);
    return {
      privateKey: pair.privateKey,
      publicKey: pair.publicKey,
      publicJwk,
      pubkeyFingerprint,
      storage: "ephemeral",
    };
  }

  const targetPath = path.resolve(signingKeyPath);
  let privateKey;
  if (fs.existsSync(targetPath)) {
    const pem = fs.readFileSync(targetPath, "utf8");
    privateKey = crypto.createPrivateKey(pem);
  } else {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    const pair = crypto.generateKeyPairSync("ed25519");
    const pem = pair.privateKey.export({ type: "pkcs8", format: "pem" });
    fs.writeFileSync(targetPath, pem, { encoding: "utf8", mode: 0o600 });
    privateKey = pair.privateKey;
  }

  const publicKey = crypto.createPublicKey(privateKey);
  const publicJwk = publicKey.export({ format: "jwk" });
  const pubkeyFingerprint = crypto
    .createHash("sha256")
    .update(canonicalizeJson(publicJwk))
    .digest("hex")
    .slice(0, 16);
  return {
    privateKey,
    publicKey,
    publicJwk,
    pubkeyFingerprint,
    storage: "file",
  };
}

function downsampleSeries(rows, maxPoints = 96) {
  if (!Array.isArray(rows) || rows.length <= maxPoints) return rows;
  const step = rows.length / maxPoints;
  const out = [];
  for (let i = 0; i < maxPoints; i += 1) {
    const start = Math.floor(i * step);
    const end = Math.min(rows.length, Math.max(start + 1, Math.floor((i + 1) * step)));
    const slice = rows.slice(start, end);
    const last = slice[slice.length - 1];
    const avg = (getter) => {
      const nums = slice.map(getter).filter((v) => typeof v === "number" && Number.isFinite(v));
      if (nums.length === 0) return null;
      return nums.reduce((a, b) => a + b, 0) / nums.length;
    };
    const loadAvg = avg((r) => r.loadAvg1m);
    const memAvg = avg((r) => r.memUsedPct);
    const batAvg = avg((r) => r.batteryPct);
    const tempAvg = avg((r) => r.batteryTempC);
    out.push({
      ts: last.ts,
      loadAvg1m: loadAvg !== null ? Number(loadAvg.toFixed(2)) : 0,
      memUsedPct: memAvg !== null ? Math.round(memAvg) : 0,
      batteryPct: batAvg !== null ? Math.round(batAvg) : null,
      batteryTempC: tempAvg !== null ? Number(tempAvg.toFixed(1)) : null,
    });
  }
  return out;
}

async function defaultGetBatteryStatus() {
  try {
    const { stdout } = await execFileAsync("termux-battery-status", [], {
      timeout: 3000,
    });
    const parsed = JSON.parse(stdout);
    return {
      percentage: typeof parsed?.percentage === "number" ? parsed.percentage : null,
      temperature: typeof parsed?.temperature === "number" ? parsed.temperature : null,
      status: typeof parsed?.status === "string" ? parsed.status : "UNAVAILABLE",
      health: typeof parsed?.health === "string" ? parsed.health : null,
      plugged: typeof parsed?.plugged === "string" ? parsed.plugged : null,
      currentUa: typeof parsed?.current === "number" && Number.isFinite(parsed.current) ? parsed.current : null,
    };
  } catch {
    return {
      percentage: null,
      temperature: null,
      status: "UNAVAILABLE",
      health: null,
      plugged: null,
      currentUa: null,
    };
  }
}

async function sampleBatteryWithTimeout(getBatteryFn, timeoutMs = 1500) {
  if (typeof getBatteryFn !== "function") return null;
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(() => getBatteryFn()),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
        timer.unref?.();
      }),
    ]);
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function defaultTriggerPopupCamera(onStage, getBatteryFn, cachedPreBattery) {
  const preBattery = cachedPreBattery ?? null;
  const amStartedAt = performance.now();
  const { stdout = "" } = await execFileAsync(
    "am",
    [
      "start",
      "--activity-clear-task",
      "-a",
      "android.media.action.STILL_IMAGE_CAMERA_SECURE",
      "--ez",
      "android.intent.extra.USE_FRONT_CAMERA",
      "true",
      "--ei",
      "android.intent.extras.CAMERA_FACING",
      "1",
    ],
    { timeout: 10000 },
  );
  const amLaunchMs = Math.max(0, Math.round(performance.now() - amStartedAt));
  const amConfirmed = /Starting:\s*Intent/i.test(String(stdout));

  // Emit MOTOR_UP immediately after am start so the UI rises in one continuous
  // motion and Telegram dispatch runs in parallel inside the 3500ms hold.
  onStage?.(
    "MOTOR_UP",
    `am=${amConfirmed ? "confirmed" : "dispatched"} (${amLaunchMs}ms) · holding 3500ms`,
  );

  const waitStart = Date.now();
  let midBatteryPromise = null;
  const sampleTimer = setTimeout(() => {
    midBatteryPromise = sampleBatteryWithTimeout(getBatteryFn, 1500);
  }, 1200);
  sampleTimer.unref?.();

  await new Promise((resolve) => setTimeout(resolve, 3500));
  clearTimeout(sampleTimer);

  const midBattery = midBatteryPromise ? await midBatteryPromise : null;

  let currentDeltaMa = null;
  if (
    typeof preBattery?.currentUa === "number" &&
    Number.isFinite(preBattery.currentUa) &&
    typeof midBattery?.currentUa === "number" &&
    Number.isFinite(midBattery.currentUa)
  ) {
    const rawDeltaMa = (midBattery.currentUa - preBattery.currentUa) / 1000;
    currentDeltaMa = Math.abs(rawDeltaMa) >= 0.5 ? Number(rawDeltaMa.toFixed(1)) : null;
  }

  await execFileAsync(
    "am",
    [
      "start",
      "-a",
      "android.intent.action.MAIN",
      "-c",
      "android.intent.category.HOME",
    ],
    { timeout: 10000 },
  );
  onStage?.(
    "HOME_RETURN",
    `am start HOME dispatched · returning to launcher${
      currentDeltaMa !== null ? ` · Δ${currentDeltaMa > 0 ? "+" : ""}${currentDeltaMa}mA` : ""
    }`,
  );

  const remainingMs = Math.max(0, 3500 - (Date.now() - waitStart));
  void remainingMs;

  return {
    amLaunchMs,
    amConfirmed,
    currentDeltaMa,
    batteryHealth:
      typeof midBattery?.health === "string"
        ? midBattery.health
        : preBattery?.health ?? null,
    batteryPlugged:
      typeof midBattery?.plugged === "string"
        ? midBattery.plugged
        : preBattery?.plugged ?? null,
  };
}

async function sendTelegramMessage(token, chatId, text, extraBody = {}) {
  if (!token || !chatId) return { ok: false, messageId: null };
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text, ...extraBody }),
      },
    );
    if (!res.ok) {
      console.error("Telegram API error:", await res.text());
      return { ok: false, messageId: null };
    }
    const data = await res.json().catch(() => null);
    const messageId = Number.isFinite(data?.result?.message_id)
      ? data.result.message_id
      : null;
    return { ok: true, messageId };
  } catch (err) {
    console.error("Telegram network error:", err.message);
    return { ok: false, messageId: null };
  }
}

async function defaultAnswerCallbackQuery(token, callbackQueryId, text) {
  if (!token || !callbackQueryId) return false;
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${token}/answerCallbackQuery`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callback_query_id: callbackQueryId, text }),
      },
    );
    return res.ok;
  } catch (err) {
    console.error("Telegram answerCallbackQuery error:", err.message);
    return false;
  }
}

function initDatabase(dbPath) {
  const db = new DatabaseSync(dbPath);
  if (dbPath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS pings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      sender TEXT,
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS daily_salts (
      day TEXT PRIMARY KEY,
      salt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS visits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      path TEXT NOT NULL,
      visitor_hash TEXT NOT NULL,
      returning_visitor_id TEXT,
      is_returning INTEGER DEFAULT 0,
      country TEXT,
      city TEXT,
      region TEXT,
      timezone TEXT,
      referer TEXT,
      ref_param TEXT,
      utm_source TEXT,
      utm_medium TEXT,
      utm_campaign TEXT,
      device_type TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_visits_created_at ON visits(created_at);
    CREATE INDEX IF NOT EXISTS idx_visits_vid ON visits(returning_visitor_id);

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      visitor_id TEXT NOT NULL,
      visitor_hash TEXT NOT NULL,
      event_type TEXT NOT NULL,
      target TEXT,
      meta_json TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_events_created_at ON events(created_at);
  `);

  const pingColumns = new Set(
    db
      .prepare("PRAGMA table_info(pings)")
      .all()
      .map((col) => col.name),
  );
  const additivePingCols = [
    ["ping_id", "TEXT"],
    ["acked_at", "TEXT"],
    ["ack_reply", "TEXT"],
    ["prev_hash", "TEXT"],
    ["entry_hash", "TEXT"],
    ["receipt_json", "TEXT"],
    ["signature_b64", "TEXT"],
    ["ack_signature_b64", "TEXT"],
    ["edge_pop", "TEXT"],
  ];
  for (const [col, colType] of additivePingCols) {
    if (!pingColumns.has(col)) {
      db.exec(`ALTER TABLE pings ADD COLUMN ${col} ${colType};`);
    }
  }
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_pings_ping_id ON pings(ping_id);

    CREATE TABLE IF NOT EXISTS telemetry_samples (
      ts INTEGER PRIMARY KEY,
      load_1m REAL NOT NULL,
      mem_pct INTEGER NOT NULL,
      bat_pct INTEGER,
      bat_temp_c REAL
    );

    CREATE TABLE IF NOT EXISTS boot_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      started_at TEXT DEFAULT CURRENT_TIMESTAMP,
      os_uptime_sec INTEGER NOT NULL,
      release TEXT,
      kind TEXT NOT NULL
    );
  `);

  return db;
}

export function createApp(options = {}) {
  const dbPath = options.dbPath ?? "pings.db";
  const publicDir = options.publicDir ?? path.resolve("public");
  const rawCooldown = Number(
    options.cooldownMs ?? process.env.CAMERA_COOLDOWN_MS ?? 60000,
  );
  const cooldownMs =
    Number.isFinite(rawCooldown) && rawCooldown > 0 ? rawCooldown : 60000;
  const rawRetention = Number(
    options.retentionDays ?? process.env.ANALYTICS_RETENTION_DAYS ?? 90,
  );
  const retentionDays =
    Number.isFinite(rawRetention) && rawRetention >= 1
      ? Math.floor(rawRetention)
      : 90;
  const adminToken = (options.adminToken ?? process.env.ADMIN_TOKEN ?? "").trim();
  const telegramPingToken = (
    options.telegramPingToken ?? process.env.TELEGRAM_BOT_TOKEN ?? ""
  ).trim();
  const telegramReportsToken = (
    options.telegramReportsToken ?? process.env.TELEGRAM_REPORTS_BOT_TOKEN ?? ""
  ).trim();
  const telegramBookingsToken = (
    options.telegramBookingsToken ?? process.env.TELEGRAM_BOOKINGS_BOT_TOKEN ?? ""
  ).trim();
  const calWebhookSecret = (
    options.calWebhookSecret ?? process.env.CAL_WEBHOOK_SECRET ?? ""
  ).trim();
  const telegramChatId = (
    options.telegramChatId ?? process.env.TELEGRAM_CHAT_ID ?? ""
  ).trim();
  const bookingUrl = sanitizeHttpsUrl(
    options.bookingUrl ?? process.env.BOOKING_URL ?? "",
  );
  const appRelease = sanitizeText(
    options.release ?? process.env.SENTRY_RELEASE ?? "phone-cloud@1.0.0",
    64,
  ) || "phone-cloud@1.0.0";
  const isMemoryDb = dbPath === ":memory:";
  const defaultKeyPath = isMemoryDb
    ? ":memory:"
    : path.join(path.dirname(path.resolve(dbPath)), "phone-cloud-ed25519.pem");
  const signingKeyPath = (
    options.signingKeyPath ?? process.env.SIGNING_KEY_PATH ?? defaultKeyPath
  ).trim();
  const signing = loadOrCreateSigningKeyPair(signingKeyPath, isMemoryDb);
  const memTotalGb = Number((os.totalmem() / 1024 ** 3).toFixed(2));

  const triggerCamera = options.triggerCamera ?? defaultTriggerPopupCamera;
  const getBatteryStatus = options.getBatteryStatus ?? defaultGetBatteryStatus;
  const sendPingAlert =
    options.sendPingAlert ??
    ((text, meta = {}) =>
      sendTelegramMessage(
        telegramPingToken,
        telegramChatId,
        text,
        meta.replyMarkup ? { reply_markup: meta.replyMarkup } : {},
      ));
  const answerCallbackQuery =
    options.answerCallbackQuery ??
    ((callbackQueryId, text) =>
      defaultAnswerCallbackQuery(telegramPingToken, callbackQueryId, text));
  const sendReportDigest =
    options.sendReportDigest ??
    (async (text) =>
      (await sendTelegramMessage(telegramReportsToken, telegramChatId, text)).ok);
  const sendBookingAlert =
    options.sendBookingAlert ??
    (async (text) =>
      (await sendTelegramMessage(telegramBookingsToken, telegramChatId, text)).ok);

  const db = initDatabase(dbPath);
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  let lastTriggerAt = 0;
  let cameraBusy = false;
  let cameraPhase = "idle";
  let activePingPop = null;
  let latestTelemetry = null;
  let latestTelemetryAt = 0;
  let latestBatteryRaw = null;
  let telemetryPollInFlight = null;
  let telemetryTimer = null;
  const maxSseClients = options.maxSseClients ?? 50;
  const maxSsePerIp = options.maxSsePerIp ?? 4;
  const sseClients = new Set();
  const sseClientIps = new Map();
  const sseClientPops = new Map();
  const sseCountByIp = new Map();
  const telegramMessageToPingId = new Map();
  const recentLoadRing = [];
  const pendingSamples = [];
  let historyCache = { "24h": null, "7d": null };
  let sampleTimer = null;
  let flushTimer = null;
  const eld = monitorEventLoopDelay({ resolution: 20 });
  eld.enable();

  const currentBootUptime = Math.floor(os.uptime());
  const prevBoot = db
    .prepare("SELECT os_uptime_sec, release FROM boot_events ORDER BY id DESC LIMIT 1")
    .get();
  let bootKind = "cold_boot";
  if (prevBoot) {
    if (currentBootUptime < Number(prevBoot.os_uptime_sec || 0)) {
      bootKind = "cold_boot";
    } else if ((prevBoot.release || "") !== appRelease) {
      bootKind = "release_deploy";
    } else {
      bootKind = "process_restart";
    }
  }
  db.prepare(
    "INSERT INTO boot_events (os_uptime_sec, release, kind) VALUES (?, ?, ?)",
  ).run(currentBootUptime, appRelease, bootKind);

  function flushTelemetrySamples() {
    if (pendingSamples.length === 0) return 0;
    const batch = pendingSamples.splice(0, pendingSamples.length);
    try {
      db.exec("BEGIN");
      const stmt = db.prepare(
        `INSERT OR REPLACE INTO telemetry_samples (ts, load_1m, mem_pct, bat_pct, bat_temp_c)
         VALUES (?, ?, ?, ?, ?)`,
      );
      for (const s of batch) {
        stmt.run(s.ts, s.loadAvg1m, s.memUsedPct, s.batteryPct, s.batteryTempC);
      }
      db.exec("COMMIT");
      historyCache = { "24h": null, "7d": null };
      return batch.length;
    } catch (err) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // Ignore rollback failure
      }
      console.error("Failed flushing telemetry samples:", err.message);
      return 0;
    }
  }

  function recordTelemetrySample(snapshot) {
    if (!snapshot) return;
    const tsMinute = Math.floor(Date.now() / 60000) * 60000;
    const existingLast = pendingSamples[pendingSamples.length - 1];
    const entry = {
      ts: tsMinute,
      loadAvg1m: snapshot.loadAvg1m,
      memUsedPct: snapshot.memUsedPct,
      batteryPct: snapshot.batteryPct,
      batteryTempC: snapshot.batteryTempC,
    };
    if (existingLast && existingLast.ts === tsMinute) {
      pendingSamples[pendingSamples.length - 1] = entry;
    } else {
      pendingSamples.push(entry);
      if (pendingSamples.length > 60) {
        pendingSamples.shift();
      }
    }
  }

  if (!options.disableHistorySampler) {
    sampleTimer = setInterval(() => {
      if (latestTelemetry && Date.now() - latestTelemetryAt < 90_000) {
        recordTelemetrySample(latestTelemetry);
      } else {
        void pollAndBroadcastTelemetry({ forceBattery: true }).then((snap) => {
          recordTelemetrySample(snap);
        });
      }
    }, 60 * 1000);
    sampleTimer.unref?.();

    flushTimer = setInterval(() => {
      flushTelemetrySamples();
    }, 5 * 60 * 1000);
    flushTimer.unref?.();
  }

  const PRESET_ACK_REPLIES = {
    wave: "Matej saw the camera pop up and waved back from Pula!",
    desk: "Matej is at his desk in Pula — thanks for stopping by!",
    book: "Saw the camera pop up! Grab a 15-min intro slot directly here:",
  };
  const PRESET_PUBLIC_REPLIES = {
    wave: "Matej waved back from Pula",
    desk: "Matej is at his desk in Pula",
    book: "Matej replied live from Pula",
  };
  let pollerStopped = false;
  let pollerAbortController = null;
  let pollerRetryTimer = null;

  function getActivePops() {
    const counts = new Map();
    for (const pop of sseClientPops.values()) {
      counts.set(pop, (counts.get(pop) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([pop, count]) => ({ pop, count }));
  }

  function getClientIp(req) {
    // Safe to trust CF-Connecting-IP solely because Express binds strictly to 127.0.0.1 behind Cloudflare Tunnel.
    const cfIp = req.get("cf-connecting-ip");
    const first = typeof cfIp === "string" ? cfIp.split(",")[0]?.trim() : "";
    return first || req.ip || req.socket?.remoteAddress || "unknown";
  }

  function removeSseClient(res) {
    if (!sseClients.delete(res)) return;
    const ip = sseClientIps.get(res);
    sseClientIps.delete(res);
    sseClientPops.delete(res);
    if (ip !== undefined) {
      const nextCount = (sseCountByIp.get(ip) || 1) - 1;
      if (nextCount <= 0) {
        sseCountByIp.delete(ip);
      } else {
        sseCountByIp.set(ip, nextCount);
      }
    }
    if (sseClients.size === 0) {
      stopTelemetryPoller();
    }
  }

  function broadcastSseEvent(eventName, payload) {
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(frame);
      } catch {
        removeSseClient(client);
      }
    }
  }

  function rememberTelegramMessage(messageId, pingId) {
    if (!Number.isFinite(messageId) || !pingId) return;
    if (telegramMessageToPingId.size >= 100) {
      const oldestKey = telegramMessageToPingId.keys().next().value;
      if (oldestKey !== undefined) {
        telegramMessageToPingId.delete(oldestKey);
      }
    }
    telegramMessageToPingId.set(messageId, pingId);
  }

  async function handleTelegramUpdate(update) {
    if (!telegramChatId || !update || typeof update !== "object") {
      return { handled: false };
    }

    const cq = update.callback_query;
    if (cq && typeof cq === "object") {
      const fromId = String(cq.from?.id ?? "");
      const chatId = String(cq.message?.chat?.id ?? "");
      if (
        !timingSafeTokenMatch(fromId, telegramChatId) ||
        !timingSafeTokenMatch(chatId, telegramChatId)
      ) {
        return { handled: false };
      }

      const match =
        typeof cq.data === "string"
          ? cq.data.match(/^ack:([a-z0-9_-]{6,32}):(wave|desk|book)$/i)
          : null;
      if (!match) {
        return { handled: false };
      }

      const pingId = match[1];
      const presetKey = match[2].toLowerCase();
      if (presetKey === "book" && !bookingUrl) {
        return { handled: false };
      }
      const reply = PRESET_ACK_REPLIES[presetKey];
      const existing = db
        .prepare("SELECT id, edge_pop FROM pings WHERE ping_id = ?")
        .get(pingId);
      if (!existing || !reply) {
        return { handled: false };
      }

      const ackedAt = new Date().toISOString();
      const ackCanonical = canonicalizeJson({
        ackedAt,
        kind: "preset",
        pingId,
      });
      const ackSignatureB64 = crypto
        .sign(null, Buffer.from(ackCanonical), signing.privateKey)
        .toString("base64");

      db.prepare(
        "UPDATE pings SET acked_at = ?, ack_reply = ?, ack_signature_b64 = ? WHERE ping_id = ?",
      ).run(ackedAt, reply, ackSignatureB64, pingId);

      const popSuffix = existing.edge_pop ? ` to a ping via [${existing.edge_pop}]` : "";
      const ackPayload = {
        pingId,
        kind: "preset",
        label: "Matej acknowledged from Pula",
        reply,
        publicReply: `${PRESET_PUBLIC_REPLIES[presetKey]}${popSuffix}`,
        ackedAt,
        ackSignatureB64,
      };
      if (presetKey === "book" && bookingUrl) {
        ackPayload.ctaUrl = bookingUrl;
        ackPayload.ctaLabel = "Book 15-Min Intro";
      }

      broadcastSseEvent("ping_ack", ackPayload);
      await answerCallbackQuery(
        cq.id,
        presetKey === "book"
          ? "Booking link sent live to visitor's browser!"
          : "Sent live to visitor's browser!",
      );
      return { handled: true, pingId, kind: "preset", presetKey };
    }

    const msg = update.message;
    if (msg && typeof msg === "object" && msg.reply_to_message) {
      const fromId = String(msg.from?.id ?? "");
      const chatId = String(msg.chat?.id ?? "");
      if (
        !timingSafeTokenMatch(fromId, telegramChatId) ||
        !timingSafeTokenMatch(chatId, telegramChatId)
      ) {
        return { handled: false };
      }

      const replyToMsgId = msg.reply_to_message.message_id;
      const pingId = telegramMessageToPingId.get(replyToMsgId);
      const reply = sanitizeText(msg.text, 160);
      if (!pingId || !reply) {
        return { handled: false };
      }

      const ackedAt = new Date().toISOString();
      const ackCanonical = canonicalizeJson({
        ackedAt,
        kind: "custom",
        pingId,
      });
      const ackSignatureB64 = crypto
        .sign(null, Buffer.from(ackCanonical), signing.privateKey)
        .toString("base64");

      db.prepare(
        "UPDATE pings SET acked_at = ?, ack_reply = ?, ack_signature_b64 = ? WHERE ping_id = ?",
      ).run(ackedAt, reply, ackSignatureB64, pingId);

      broadcastSseEvent("ping_ack", {
        pingId,
        kind: "custom",
        label: "Live reply from Matej in Pula",
        reply,
        ackedAt,
        ackSignatureB64,
      });
      return { handled: true, pingId, kind: "custom" };
    }

    return { handled: false };
  }

  function startTelegramAckPoller() {
    if (!telegramPingToken || !telegramChatId) return;
    pollerStopped = false;
    let offset = 0;
    let backoffMs = 2000;

    const runLoop = async () => {
      try {
        pollerAbortController = new AbortController();
        const drainRes = await fetch(
          `https://api.telegram.org/bot${telegramPingToken}/getUpdates?timeout=0&offset=-1`,
          { signal: pollerAbortController.signal },
        );
        if (drainRes.ok) {
          const drainData = await drainRes.json().catch(() => null);
          const results = Array.isArray(drainData?.result) ? drainData.result : [];
          if (results.length > 0) {
            const lastId = results[results.length - 1]?.update_id;
            if (Number.isFinite(lastId)) {
              offset = lastId + 1;
            }
          }
        }
      } catch (err) {
        if (pollerStopped || err?.name === "AbortError") return;
      }

      while (!pollerStopped) {
        try {
          pollerAbortController = new AbortController();
          const params = new URLSearchParams({
            timeout: "25",
            offset: String(offset),
            allowed_updates: JSON.stringify(["callback_query", "message"]),
          });
          const res = await fetch(
            `https://api.telegram.org/bot${telegramPingToken}/getUpdates?${params.toString()}`,
            { signal: pollerAbortController.signal },
          );
          if (!res.ok) {
            throw new Error(`Telegram getUpdates HTTP ${res.status}`);
          }
          const data = await res.json();
          const updates = Array.isArray(data?.result) ? data.result : [];
          backoffMs = 2000;
          for (const update of updates) {
            if (Number.isFinite(update?.update_id)) {
              offset = Math.max(offset, update.update_id + 1);
            }
            try {
              await handleTelegramUpdate(update);
            } catch (err) {
              console.error("Telegram update handler error:", err?.message || err);
            }
          }
        } catch (err) {
          if (pollerStopped || err?.name === "AbortError") return;
          console.error("Telegram ack poller error:", err?.message || err);
          await new Promise((resolve) => {
            pollerRetryTimer = setTimeout(resolve, backoffMs);
            pollerRetryTimer.unref?.();
          });
          backoffMs = Math.min(30000, backoffMs * 2);
        }
      }
    };

    void runLoop();
  }

  function getDailySalt(dayKey = getUtcDayKey()) {
    const existing = db
      .prepare("SELECT salt FROM daily_salts WHERE day = ?")
      .get(dayKey);
    if (existing?.salt) return existing.salt;

    const salt = crypto.randomBytes(32).toString("hex");
    db.prepare("INSERT OR IGNORE INTO daily_salts (day, salt) VALUES (?, ?)").run(
      dayKey,
      salt,
    );
    db.prepare("DELETE FROM daily_salts WHERE day < ?").run(dayKey);
    const row = db
      .prepare("SELECT salt FROM daily_salts WHERE day = ?")
      .get(dayKey);
    return row?.salt || salt;
  }

  function hashVisitor(req) {
    const salt = getDailySalt();
    const ip = getClientIp(req);
    const ua = req.get("user-agent") || "";
    return crypto
      .createHash("sha256")
      .update(`${salt}:${ip}:${ua}`)
      .digest("hex");
  }

  function pruneAnalytics(days = retentionDays) {
    const safeDays = Math.max(1, Math.floor(Number(days) || 90));
    const modifier = `-${safeDays} days`;
    const vRes = db
      .prepare("DELETE FROM visits WHERE created_at < datetime('now', ?)")
      .run(modifier);
    const eRes = db
      .prepare("DELETE FROM events WHERE created_at < datetime('now', ?)")
      .run(modifier);
    const pRes = db
      .prepare(
        `UPDATE pings
         SET sender = NULL, note = NULL, ack_reply = NULL
         WHERE created_at < datetime('now', ?)
           AND (sender IS NOT NULL OR note IS NOT NULL OR ack_reply IS NOT NULL)`,
      )
      .run(modifier);
    const sRes = db
      .prepare("DELETE FROM daily_salts WHERE day < date('now')")
      .run();
    const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const tRes = db
      .prepare("DELETE FROM telemetry_samples WHERE ts < ?")
      .run(sevenDaysAgoMs);
    return {
      deletedVisits: Number(vRes.changes || 0),
      deletedEvents: Number(eRes.changes || 0),
      scrubbedPings: Number(pRes.changes || 0),
      deletedSalts: Number(sRes.changes || 0),
      deletedSamples: Number(tRes.changes || 0),
    };
  }

  function buildAdminStats() {
    const queryWindow = (hours) => {
      const mod = `-${hours} hours`;
      const row = db
        .prepare(
          `SELECT
             COUNT(*) AS totalVisits,
             COUNT(DISTINCT visitor_hash) AS uniqueVisitors,
             COUNT(DISTINCT CASE WHEN is_returning = 1 AND returning_visitor_id IS NOT NULL THEN returning_visitor_id END) AS returningVisitors
           FROM visits
           WHERE created_at >= datetime('now', ?)`,
        )
        .get(mod);
      return {
        totalVisits: Number(row?.totalVisits || 0),
        uniqueVisitors: Number(row?.uniqueVisitors || 0),
        returningVisitors: Number(row?.returningVisitors || 0),
      };
    };

    const devices = db
      .prepare(
        `SELECT COALESCE(device_type, 'desktop') AS deviceType, COUNT(*) AS count
         FROM visits
         WHERE created_at >= datetime('now', '-30 days')
         GROUP BY device_type
         ORDER BY count DESC`,
      )
      .all();

    const topLocations = db
      .prepare(
        `SELECT
           COALESCE(NULLIF(country, ''), 'Unknown') AS country,
           COALESCE(NULLIF(city, ''), 'Unknown') AS city,
           COUNT(*) AS count
         FROM visits
         WHERE created_at >= datetime('now', '-30 days')
         GROUP BY country, city
         ORDER BY count DESC
         LIMIT 12`,
      )
      .all();

    const attribution = db
      .prepare(
        `SELECT
           COALESCE(NULLIF(ref_param, ''), NULLIF(utm_source, ''), NULLIF(referer, ''), 'Direct') AS source,
           COUNT(*) AS count
         FROM visits
         WHERE created_at >= datetime('now', '-30 days')
         GROUP BY source
         ORDER BY count DESC
         LIMIT 12`,
      )
      .all();

    const cvDownloadsRow = db
      .prepare(
        `SELECT COUNT(*) AS count FROM events
         WHERE event_type = 'cv_download' AND created_at >= datetime('now', '-30 days')`,
      )
      .get();

    const topProjects = db
      .prepare(
        `SELECT COALESCE(NULLIF(target, ''), 'unknown') AS target, COUNT(*) AS count
         FROM events
         WHERE event_type = 'project_click' AND created_at >= datetime('now', '-30 days')
         GROUP BY target
         ORDER BY count DESC
         LIMIT 10`,
      )
      .all();

    const externalLinks = db
      .prepare(
        `SELECT COALESCE(NULLIF(target, ''), 'unknown') AS target, COUNT(*) AS count
         FROM events
         WHERE event_type = 'external_link' AND created_at >= datetime('now', '-30 days')
         GROUP BY target
         ORDER BY count DESC
         LIMIT 10`,
      )
      .all();

    const scrollMilestones = db
      .prepare(
        `SELECT COALESCE(NULLIF(target, ''), '0') AS milestone, COUNT(*) AS count
         FROM events
         WHERE event_type = 'scroll_depth' AND created_at >= datetime('now', '-30 days')
         GROUP BY target
         ORDER BY CAST(target AS INTEGER) ASC`,
      )
      .all();

    const totalPingsRow = db
      .prepare("SELECT COUNT(*) AS count FROM pings")
      .get();

    const recentPings = db
      .prepare(
        `SELECT id, created_at, sender, note
         FROM pings
         ORDER BY id DESC
         LIMIT 20`,
      )
      .all();

    return {
      generatedAt: new Date().toISOString(),
      retentionDays,
      windows: {
        "24h": queryWindow(24),
        "7d": queryWindow(24 * 7),
        "30d": queryWindow(24 * 30),
      },
      devices,
      topLocations,
      attribution,
      events: {
        cvDownloads: Number(cvDownloadsRow?.count || 0),
        topProjects,
        externalLinks,
        scrollMilestones,
      },
      totalPings: Number(totalPingsRow?.count || 0),
      recentPings,
    };
  }

  function formatDigestText(stats) {
    const w24 = stats.windows["24h"];
    const w7 = stats.windows["7d"];
    const topLoc = stats.topLocations
      .slice(0, 3)
      .map((l) => `${l.city}, ${l.country} (${l.count})`)
      .join(" | ");
    const topRef = stats.attribution
      .slice(0, 3)
      .map((a) => `${a.source} (${a.count})`)
      .join(" | ");

    return [
      "Phone Cloud Daily Digest (Mi 9T · Pula)",
      `24h: ${w24.totalVisits} visits · ${w24.uniqueVisitors} unique · ${w24.returningVisitors} returning`,
      `7d: ${w7.totalVisits} visits · ${w7.uniqueVisitors} unique`,
      `30d Events: ${stats.events.cvDownloads} CV downloads · ${stats.totalPings} total desk pings`,
      topLoc ? `Top locations (30d): ${topLoc}` : "Top locations (30d): none yet",
      topRef ? `Top sources (30d): ${topRef}` : "Top sources (30d): none yet",
    ].join("\n");
  }

  async function sendDailyDigest() {
    if (!telegramReportsToken || !telegramChatId) {
      return { sent: false, reason: "TELEGRAM_REPORTS_BOT_TOKEN or TELEGRAM_CHAT_ID not configured" };
    }
    const stats = buildAdminStats();
    const digest = formatDigestText(stats);
    const ok = await sendReportDigest(digest);
    return { sent: ok, digest };
  }

  function recordTier1Visit(req) {
    try {
      const cookies = parseCookies(req.get("cookie"));
      const rawVid = cookies.get("pc_vid");
      const returningVisitorId = rawVid && UUID_RE.test(rawVid) ? rawVid : null;

      let isReturning = 0;
      if (returningVisitorId) {
        const prev = db
          .prepare("SELECT 1 FROM visits WHERE returning_visitor_id = ? LIMIT 1")
          .get(returningVisitorId);
        if (prev) isReturning = 1;
      }

      const visitorHash = hashVisitor(req);
      const q = req.query || {};

      db.prepare(
        `INSERT INTO visits (
          path, visitor_hash, returning_visitor_id, is_returning,
          country, city, region, timezone,
          referer, ref_param, utm_source, utm_medium, utm_campaign, device_type
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        sanitizeText(req.path, 100) || "/",
        visitorHash,
        returningVisitorId,
        isReturning,
        sanitizeText(req.get("cf-ipcountry"), 16) || null,
        sanitizeText(req.get("cf-ipcity"), 80) || null,
        sanitizeText(req.get("cf-region"), 80) || null,
        sanitizeText(req.get("cf-timezone"), 64) || null,
        sanitizeText(req.get("referer"), 240) || null,
        sanitizeText(q.ref, 80) || null,
        sanitizeText(q.utm_source, 80) || null,
        sanitizeText(q.utm_medium, 80) || null,
        sanitizeText(q.utm_campaign, 80) || null,
        classifyDevice(req.get("user-agent")),
      );
    } catch (err) {
      console.error("Failed recording visit:", err.message);
    }
  }

  const canonicalHost = (options.canonicalHost ?? "matejzgela.from.hr")
    .trim()
    .toLowerCase();
  const wwwHost = `www.${canonicalHost}`;

  app.use((req, res, next) => {
    const rawHost = String(req.get("host") || "")
      .split(":")[0]
      .trim()
      .toLowerCase();
    if (rawHost === wwwHost) {
      const rawUrl = req.originalUrl || "/";
      const safePath = /^\/(?![/\\])/.test(rawUrl) ? rawUrl : "/";
      const status =
        req.method === "GET" || req.method === "HEAD" ? 301 : 308;
      return res.redirect(status, `https://${canonicalHost}${safePath}`);
    }
    return next();
  });

  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    );
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://*.ingest.sentry.io https://*.ingest.de.sentry.io https://*.ingest.us.sentry.io; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
    );
    if (isHttpsRequest(req)) {
      res.setHeader(
        "Strict-Transport-Security",
        "max-age=31536000; includeSubDomains",
      );
    }
    return next();
  });

  // Tier 1 anonymous logging on main page loads BEFORE static middleware
  app.get(["/", "/index.html"], (req, res, next) => {
    recordTier1Visit(req);
    next();
  });

  app.get(["/admin", "/admin/"], (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.sendFile(path.join(publicDir, "index.html"), (err) => {
      if (err) next(err);
    });
  });

  app.use(
    "/assets",
    express.static(path.join(publicDir, "assets"), {
      maxAge: "365d",
      immutable: true,
      index: false,
    }),
  );

  app.use(
    express.static(publicDir, {
      maxAge: 0,
      setHeaders: (res) => {
        res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
      },
    }),
  );

  app.get("/.well-known/phone-cloud-pubkey.jwk", (_req, res) => {
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.json({
      ...signing.publicJwk,
      kid: signing.pubkeyFingerprint,
      alg: "EdDSA",
      use: "sig",
      keyStorage: signing.storage,
    });
  });

  app.use("/api", (req, res, next) => {
    const startNs = performance.now();
    const edgePop = extractEdgePop(req);
    res.locals.edgePop = edgePop;
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.setHeader("X-Mi9T-Node", "sd730-pula");
    res.setHeader("X-CF-Edge-PoP", edgePop);

    const origWriteHead = res.writeHead.bind(res);
    res.writeHead = (statusCode, statusMessage, headers) => {
      const contentType = String(res.getHeader("content-type") || "");
      if (!contentType.includes("text/event-stream") && !res.getHeader("server-timing")) {
        const totalMs = Math.max(0, performance.now() - startNs).toFixed(2);
        const parts = [];
        if (typeof res.locals.dbDurMs === "number") {
          parts.push(`db;dur=${res.locals.dbDurMs.toFixed(2)}`);
        }
        parts.push(`total;dur=${totalMs}`);
        res.setHeader("Server-Timing", parts.join(", "));
      }
      return origWriteHead(statusCode, statusMessage, headers);
    };
    next();
  });

  function buildTelemetrySnapshot(battery) {
    const totalPings = db
      .prepare("SELECT COUNT(*) AS count FROM pings")
      .get().count;
    const loadAvg1m = Number(os.loadavg()[0].toFixed(2));
    return {
      device: "Xiaomi Mi 9T (Snapdragon 730)",
      uptimeSec: Math.floor(os.uptime()),
      loadAvg1m,
      memUsedPct: Math.round(
        ((os.totalmem() - os.freemem()) / os.totalmem()) * 100,
      ),
      memTotalGb,
      batteryPct: battery.percentage,
      batteryTempC: battery.temperature,
      batteryStatus: battery.status,
      batteryHealth: battery.health ?? null,
      batteryPlugged: battery.plugged ?? null,
      totalPings,
      cooldownRemainingSec: Math.max(
        0,
        Math.ceil((lastTriggerAt + cooldownMs - Date.now()) / 1000),
      ),
      cameraBusy,
      cameraPhase,
      activeStreams: sseClients.size,
      maxStreams: maxSseClients,
      activePops: getActivePops(),
      activePingPop,
      recentLoadHistory: [...recentLoadRing],
    };
  }

  function writeTelemetryFrame(payload) {
    const frame = `data: ${JSON.stringify(payload)}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(frame);
      } catch {
        removeSseClient(client);
      }
    }
  }

  function pollAndBroadcastTelemetry({ forceBattery = true } = {}) {
    if (!forceBattery && latestTelemetry) {
      const snapshot = buildTelemetrySnapshot({
        percentage: latestTelemetry.batteryPct,
        temperature: latestTelemetry.batteryTempC,
        status: latestTelemetry.batteryStatus,
        health: latestTelemetry.batteryHealth ?? null,
        plugged: latestTelemetry.batteryPlugged ?? null,
      });
      latestTelemetry = snapshot;
      latestTelemetryAt = Date.now();
      if (sseClients.size > 0) {
        writeTelemetryFrame(snapshot);
      }
      return Promise.resolve(snapshot);
    }

    if (telemetryPollInFlight) {
      return telemetryPollInFlight;
    }

    telemetryPollInFlight = (async () => {
      try {
        const battery = await getBatteryStatus();
        latestBatteryRaw = battery;
        const loadNow = Number(os.loadavg()[0].toFixed(2));
        recentLoadRing.push(loadNow);
        if (recentLoadRing.length > 24) {
          recentLoadRing.shift();
        }
        const snapshot = buildTelemetrySnapshot(battery);
        latestTelemetry = snapshot;
        latestTelemetryAt = Date.now();
        if (sseClients.size > 0) {
          writeTelemetryFrame(snapshot);
        }
        return snapshot;
      } finally {
        telemetryPollInFlight = null;
      }
    })();

    return telemetryPollInFlight;
  }

  function startTelemetryPoller() {
    if (telemetryTimer !== null || sseClients.size === 0) return;
    telemetryTimer = setInterval(() => {
      void pollAndBroadcastTelemetry({ forceBattery: true });
    }, 2500);
    telemetryTimer.unref?.();
  }

  function stopTelemetryPoller() {
    if (telemetryTimer !== null) {
      clearInterval(telemetryTimer);
      telemetryTimer = null;
    }
  }

  const snapshotLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    keyGenerator: (req) => getClientIp(req),
    message: { error: "Snapshot rate limit exceeded" },
  });

  app.get("/api/telemetry/snapshot", snapshotLimiter, async (_req, res) => {
    res.setHeader("Cache-Control", "public, max-age=5");
    if (latestTelemetry && Date.now() - latestTelemetryAt < 5000) {
      return res.json({
        ...buildTelemetrySnapshot({
          percentage: latestTelemetry.batteryPct,
          temperature: latestTelemetry.batteryTempC,
          status: latestTelemetry.batteryStatus,
          health: latestTelemetry.batteryHealth ?? null,
          plugged: latestTelemetry.batteryPlugged ?? null,
        }),
        mode: "snapshot",
      });
    }
    const snap = await pollAndBroadcastTelemetry({ forceBattery: true });
    return res.json({ ...snap, mode: "snapshot" });
  });

  app.get("/api/telemetry/history", snapshotLimiter, (req, res) => {
    const windowKey = req.query?.window === "7d" ? "7d" : "24h";
    const cached = historyCache[windowKey];
    res.setHeader("Cache-Control", "public, max-age=60");
    if (cached && Date.now() - cached.at < 60_000) {
      return res.json(cached.payload);
    }

    const spanMs =
      windowKey === "7d" ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
    const cutoffTs = Date.now() - spanMs;
    const dbRows = db
      .prepare(
        `SELECT ts, load_1m AS loadAvg1m, mem_pct AS memUsedPct, bat_pct AS batteryPct, bat_temp_c AS batteryTempC
         FROM telemetry_samples
         WHERE ts >= ?
         ORDER BY ts ASC`,
      )
      .all(cutoffTs);

    const combined = [...dbRows];
    for (const pending of pendingSamples) {
      if (pending.ts >= cutoffTs) {
        const last = combined[combined.length - 1];
        if (last && last.ts === pending.ts) {
          combined[combined.length - 1] = pending;
        } else {
          combined.push(pending);
        }
      }
    }

    const bootEvents = db
      .prepare(
        `SELECT id, started_at AS startedAt, os_uptime_sec AS osUptimeSec, release, kind
         FROM boot_events
         ORDER BY id DESC
         LIMIT 10`,
      )
      .all();

    const pingTimestamps = db
      .prepare(
        `SELECT created_at AS createdAt
         FROM pings
         WHERE created_at >= datetime('now', ?)
         ORDER BY id DESC
         LIMIT 40`,
      )
      .all(windowKey === "7d" ? "-7 days" : "-24 hours")
      .map((row) => row.createdAt);

    const payload = {
      window: windowKey,
      samples: downsampleSeries(combined, 96),
      bootEvents,
      pingTimestamps,
    };
    historyCache[windowKey] = { at: Date.now(), payload };
    return res.json(payload);
  });

  const xrayLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    keyGenerator: (req) => getClientIp(req),
    message: { error: "X-Ray rate limit exceeded" },
  });

  app.get("/api/xray", xrayLimiter, (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const totalStart = performance.now();
    const dbStart = performance.now();
    db.prepare("SELECT COUNT(*) AS count FROM pings").get();
    const pageCountRow = db.prepare("PRAGMA page_count").get();
    const pageSizeRow = db.prepare("PRAGMA page_size").get();
    const freeListRow = db.prepare("PRAGMA freelist_count").get();
    const dbLatencyMs = Number((performance.now() - dbStart).toFixed(3));
    res.locals.dbDurMs = dbLatencyMs;

    const heap = v8.getHeapStatistics();
    const mem = process.memoryUsage();
    const pageCount = Number(pageCountRow?.page_count || 0);
    const pageSize = Number(pageSizeRow?.page_size || 4096);
    const freelistCount = Number(freeListRow?.freelist_count || 0);
    const p50Raw = eld.percentile(50);
    const p99Raw = eld.percentile(99);
    const p50 = Number.isFinite(p50Raw) ? Number((p50Raw / 1e6).toFixed(2)) : 0;
    const p99 = Number.isFinite(p99Raw) ? Number((p99Raw / 1e6).toFixed(2)) : 0;
    const totalServerMs = Number((performance.now() - totalStart).toFixed(3));

    return res.json({
      node: "sd730-pula",
      edgePop: res.locals.edgePop || "LOCAL",
      dbLatencyMs,
      totalServerMs,
      eventLoopLagMs: { p50, p99 },
      heapUsedMb: Number((mem.heapUsed / 1024 ** 2).toFixed(1)),
      heapLimitMb: Number((heap.heap_size_limit / 1024 ** 2).toFixed(1)),
      sqlitePages: pageCount,
      sqliteFreePages: freelistCount,
      sqliteSizeKb: Math.round((pageCount * pageSize) / 1024),
      activeStreams: sseClients.size,
      maxStreams: maxSseClients,
      activePops: getActivePops(),
      nodeVersion: process.version,
      release: appRelease,
    });
  });

  app.get("/api/ledger/recent", xrayLimiter, (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const rows = db
      .prepare(
        `SELECT id, ping_id AS pingId, edge_pop AS edgePop, prev_hash AS prevHash,
                entry_hash AS entryHash, receipt_json AS receiptJson,
                signature_b64 AS signatureB64, acked_at AS ackedAt,
                ack_signature_b64 AS ackSignatureB64
         FROM pings
         WHERE entry_hash IS NOT NULL AND receipt_json IS NOT NULL
         ORDER BY id DESC
         LIMIT 20`,
      )
      .all();

    const entries = rows.map((row) => {
      let receipt = null;
      try {
        receipt = JSON.parse(row.receiptJson);
      } catch {
        receipt = null;
      }
      return {
        seq: row.id,
        pingId: row.pingId,
        edgePop: row.edgePop || "LOCAL",
        prevHash: row.prevHash,
        entryHash: row.entryHash,
        receipt,
        receiptJson: row.receiptJson,
        signatureB64: row.signatureB64,
        ackedAt: row.ackedAt || null,
        ackSignatureB64: row.ackSignatureB64 || null,
      };
    });

    return res.json({
      pubkeyFingerprint: signing.pubkeyFingerprint,
      keyStorage: signing.storage,
      entries,
    });
  });

  app.get("/api/telemetry", (req, res) => {
    if (sseClients.size >= maxSseClients) {
      return res.status(503).json({
        error: "Telemetry stream capacity reached",
        snapshotUrl: "/api/telemetry/snapshot",
        activeStreams: sseClients.size,
        maxStreams: maxSseClients,
      });
    }
    const clientIp = getClientIp(req);
    const ipCount = sseCountByIp.get(clientIp) || 0;
    if (ipCount >= maxSsePerIp) {
      return res
        .status(429)
        .json({ error: "Too many concurrent telemetry streams from this IP" });
    }

    const edgePop = extractEdgePop(req);
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    sseClients.add(res);
    sseClientIps.set(res, clientIp);
    sseClientPops.set(res, edgePop);
    sseCountByIp.set(clientIp, ipCount + 1);
    startTelemetryPoller();

    if (latestTelemetry && Date.now() - latestTelemetryAt < 2500) {
      const immediate = buildTelemetrySnapshot({
        percentage: latestTelemetry.batteryPct,
        temperature: latestTelemetry.batteryTempC,
        status: latestTelemetry.batteryStatus,
        health: latestTelemetry.batteryHealth ?? null,
        plugged: latestTelemetry.batteryPlugged ?? null,
      });
      res.write(`data: ${JSON.stringify(immediate)}\n\n`);
      void sendIpQuotaToClient(res, clientIp);
    } else {
      void pollAndBroadcastTelemetry({ forceBattery: true }).then(() =>
        sendIpQuotaToClient(res, clientIp),
      );
    }

    req.on("close", () => {
      removeSseClient(res);
    });
  });

  const pingWindowMs = 15 * 60 * 1000;
  const pingMaxPerWindow = options.pingMaxPerWindow ?? 2;

  async function getIpPingQuota(clientIp) {
    const info = await pingLimiter.getKey(clientIp);
    const now = Date.now();
    if (!info || !info.resetTime || info.resetTime.getTime() <= now) {
      return {
        limit: pingMaxPerWindow,
        remaining: pingMaxPerWindow,
        resetSec: 0,
      };
    }
    return {
      limit: pingMaxPerWindow,
      remaining: Math.max(0, pingMaxPerWindow - Number(info.totalHits || 0)),
      resetSec: Math.max(0, Math.ceil((info.resetTime.getTime() - now) / 1000)),
    };
  }

  async function sendIpQuotaToClient(res, clientIp) {
    if (!sseClients.has(res) || res.writableEnded) return;
    const quota = await getIpPingQuota(clientIp);
    if (!sseClients.has(res) || res.writableEnded) return;
    try {
      res.write(`event: ping_quota\ndata: ${JSON.stringify(quota)}\n\n`);
    } catch {
      removeSseClient(res);
    }
  }

  async function broadcastIpQuota(clientIp) {
    const quota = await getIpPingQuota(clientIp);
    const frame = `event: ping_quota\ndata: ${JSON.stringify(quota)}\n\n`;
    for (const client of sseClients) {
      if (sseClientIps.get(client) !== clientIp) continue;
      if (client.writableEnded) {
        removeSseClient(client);
        continue;
      }
      try {
        client.write(frame);
      } catch {
        removeSseClient(client);
      }
    }
  }

  const pingLimiter = rateLimit({
    windowMs: pingWindowMs,
    max: pingMaxPerWindow,
    standardHeaders: true,
    keyGenerator: (req) => getClientIp(req),
    handler: (req, res) => {
      const clientIp = getClientIp(req);
      const resetTime = req.rateLimit?.resetTime;
      const resetSec =
        resetTime instanceof Date
          ? Math.max(0, Math.ceil((resetTime.getTime() - Date.now()) / 1000))
          : Math.ceil(pingWindowMs / 1000);
      const ipQuota = {
        limit: pingMaxPerWindow,
        remaining: 0,
        resetSec,
      };
      void broadcastIpQuota(clientIp);
      return res.status(429).json({
        error:
          "Desk camera rate limit reached for this network (2 pings / 15 min). Please try again in 15 minutes.",
        ipQuota,
      });
    },
  });

  app.get("/api/ping-status", snapshotLimiter, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const quota = await getIpPingQuota(getClientIp(req));
    return res.json({
      ...quota,
      cooldownRemainingSec: Math.max(
        0,
        Math.ceil((lastTriggerAt + cooldownMs - Date.now()) / 1000),
      ),
    });
  });

  const PING_ID_RE = /^[a-z0-9_-]{6,32}$/i;

  function checkCameraCooldown(_req, res, next) {
    const waitMs = lastTriggerAt + cooldownMs - Date.now();
    if (cameraBusy || waitMs > 0) {
      return res.status(429).json({
        error: "Hardware motor cooling down",
        retryAfterSec: Math.max(1, Math.ceil(waitMs / 1000)),
      });
    }
    return next();
  }

  app.post(
    "/api/ping-desk",
    express.json({ limit: "8kb" }),
    checkCameraCooldown,
    pingLimiter,
    async (req, res) => {
      const now = Date.now();
      const waitMs = lastTriggerAt + cooldownMs - now;
      if (cameraBusy || waitMs > 0) {
        return res.status(429).json({
          error: "Hardware motor cooling down",
          retryAfterSec: Math.max(1, Math.ceil(waitMs / 1000)),
        });
      }

      cameraBusy = true;
      cameraPhase = "intent_sent";
      const clientIp = getClientIp(req);
      const edgePop = extractEdgePop(req);
      activePingPop = edgePop;
      lastTriggerAt = now;
      const sender =
        sanitizeText(req.body?.sender, 40) || "Anonymous Recruiter";
      const note = sanitizeText(req.body?.note, 120);
      const intent = req.body?.intent === "hiring" ? "hiring" : "testing";
      const rawPingId =
        typeof req.body?.pingId === "string" ? req.body.pingId.trim() : "";
      const pingId = PING_ID_RE.test(rawPingId)
        ? rawPingId
        : crypto.randomBytes(6).toString("hex");

      const trace = [];
      const startedAt = Date.now();
      const seenStages = new Set();
      const emitTrace = (stage, detail, status = "ok") => {
        if (stage === "INTENT_SENT") cameraPhase = "intent_sent";
        else if (stage === "MOTOR_UP") cameraPhase = "motor_up";
        else if (stage === "HOME_RETURN") cameraPhase = "home_return";
        else if (stage === "ERROR") cameraPhase = "idle";

        const entry = {
          pingId,
          stage,
          detail,
          status,
          elapsedMs: Math.max(0, Date.now() - startedAt),
        };
        trace.push(entry);
        seenStages.add(stage);
        broadcastSseEvent("ping_trace", entry);
      };

      const alertPrefix = intent === "hiring" ? "[HIRING] " : "";
      const inlineKeyboard = [
        [
          { text: "👋 Saw it pop up!", callback_data: `ack:${pingId}:wave` },
          { text: "☕ At my desk — thanks!", callback_data: `ack:${pingId}:desk` },
        ],
      ];
      if (bookingUrl) {
        inlineKeyboard.push([
          { text: "📅 Send 15m booking link", callback_data: `ack:${pingId}:book` },
        ]);
      }

      let alertPromise = null;
      const startAlertOnce = () => {
        if (alertPromise) return alertPromise;
        alertPromise = Promise.resolve()
          .then(() =>
            sendPingAlert(
              `${alertPrefix}Desk Ping from ${sender}${note ? `: "${note}"` : ""}`,
              {
                pingId,
                intent,
                replyMarkup: { inline_keyboard: inlineKeyboard },
              },
            ),
          )
          .catch(() => false);
        return alertPromise;
      };

      try {
        emitTrace("INTENT_SENT", "am start STILL_IMAGE_CAMERA_SECURE (front)");
        if (sseClients.size > 0) {
          void pollAndBroadcastTelemetry({ forceBattery: false });
        }
        const hwMeta =
          (await triggerCamera(
            (stage, detail) => {
              emitTrace(stage, detail);
              if (stage === "MOTOR_UP") {
                void startAlertOnce();
              }
            },
            getBatteryStatus,
            latestBatteryRaw,
          )) || null;
        if (!seenStages.has("MOTOR_UP")) {
          emitTrace("MOTOR_UP", "Camera intent dispatched · holding 3500ms");
        }
        if (!seenStages.has("HOME_RETURN")) {
          emitTrace("HOME_RETURN", "am start HOME dispatched · returning to launcher");
        }

        const totalMs = Math.max(0, Date.now() - startedAt);
        const prevRow = db
          .prepare("SELECT id, entry_hash FROM pings WHERE entry_hash IS NOT NULL ORDER BY id DESC LIMIT 1")
          .get();
        const prevHash = prevRow?.entry_hash || "0".repeat(64);
        const insertRes = db
          .prepare("INSERT INTO pings (sender, note, ping_id, edge_pop) VALUES (?, ?, ?, ?)")
          .run(sender, note, pingId, edgePop);
        const seq = Number(insertRes.lastInsertRowid || 1);

        const receipt = {
          v: 1,
          seq,
          pingId,
          ts: new Date().toISOString(),
          edgePop,
          amLaunchMs: typeof hwMeta?.amLaunchMs === "number" ? hwMeta.amLaunchMs : null,
          amConfirmed: typeof hwMeta?.amConfirmed === "boolean" ? hwMeta.amConfirmed : null,
          holdMs: 3500,
          totalMs,
          currentDeltaMa:
            typeof hwMeta?.currentDeltaMa === "number" ? hwMeta.currentDeltaMa : null,
          batteryTempC: latestTelemetry?.batteryTempC ?? null,
          uptimeSec: Math.floor(os.uptime()),
          prevHash,
        };
        const receiptJson = canonicalizeJson(receipt);
        const entryHash = crypto
          .createHash("sha256")
          .update(receiptJson)
          .digest("hex");
        const signatureB64 = crypto
          .sign(null, Buffer.from(receiptJson), signing.privateKey)
          .toString("base64");

        db.prepare(
          "UPDATE pings SET prev_hash = ?, entry_hash = ?, receipt_json = ?, signature_b64 = ? WHERE id = ?",
        ).run(prevHash, entryHash, receiptJson, signatureB64, seq);

        const alertResult = await startAlertOnce();
        const alertOk =
          typeof alertResult === "boolean"
            ? alertResult
            : Boolean(alertResult?.ok);
        const telegramMessageId =
          typeof alertResult === "object" &&
          alertResult !== null &&
          Number.isFinite(alertResult.messageId)
            ? alertResult.messageId
            : null;
        if (telegramMessageId !== null) {
          rememberTelegramMessage(telegramMessageId, pingId);
        }

        if (alertOk) {
          emitTrace("TELEGRAM_OK", "Telegram Bot #1 alert dispatched", "ok");
        } else {
          emitTrace(
            "TELEGRAM_SKIP",
            "Telegram alert unavailable or unconfigured",
            "warn",
          );
        }

        const ipQuota = await getIpPingQuota(clientIp);
        return res.json({
          ok: true,
          pingId,
          message: "Camera raised on Matej’s desk in Pula!",
          telegramSent: alertOk,
          trace,
          receipt,
          receiptJson,
          entryHash,
          prevHash,
          signatureB64,
          pubkeyFingerprint: signing.pubkeyFingerprint,
          ipQuota,
        });
      } catch (err) {
        console.error("Camera trigger failed:", err);
        Sentry.captureException(err);
        emitTrace("ERROR", "Hardware trigger failed", "error");
        return res.status(500).json({ error: "Hardware trigger failed" });
      } finally {
        cameraBusy = false;
        cameraPhase = "idle";
        activePingPop = null;
        if (sseClients.size > 0) {
          void pollAndBroadcastTelemetry({ forceBattery: false });
        }
        void broadcastIpQuota(clientIp);
      }
    },
  );

  app.post("/api/consent", express.json({ limit: "4kb" }), (req, res) => {
    const consent = req.body?.consent;
    const secure = isHttpsRequest(req);

    if (consent === "accepted") {
      const existing = parseCookies(req.get("cookie")).get("pc_vid");
      const visitorId =
        existing && UUID_RE.test(existing) ? existing : crypto.randomUUID();
      res.setHeader(
        "Set-Cookie",
        formatCookie("pc_vid", visitorId, retentionDays * 86400, secure),
      );
      return res.json({ ok: true, consent: "accepted" });
    }

    if (consent === "declined") {
      res.setHeader("Set-Cookie", formatCookie("pc_vid", "", 0, secure));
      return res.json({ ok: true, consent: "declined" });
    }

    return res.status(400).json({ error: "Invalid consent choice" });
  });

  const eventLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    keyGenerator: (req) => getClientIp(req),
    message: { error: "Event rate limit exceeded" },
  });

  app.post(
    "/api/event",
    eventLimiter,
    express.text({ type: ["text/plain", "application/json"], limit: "8kb" }),
    (req, res) => {
      const cookies = parseCookies(req.get("cookie"));
      const visitorId = cookies.get("pc_vid");
      if (!visitorId || !UUID_RE.test(visitorId)) {
        return res.status(204).end();
      }

      let body = req.body;
      if (typeof body === "string") {
        try {
          body = JSON.parse(body);
        } catch {
          return res.status(400).json({ error: "Invalid event JSON" });
        }
      }

      const eventType = sanitizeText(body?.eventType, 40);
      if (!ALLOWED_EVENTS.has(eventType)) {
        return res.status(400).json({ error: "Unsupported eventType" });
      }

      const target = sanitizeText(body?.target, 160) || null;
      let metaJson = null;
      if (body?.meta && typeof body.meta === "object" && !Array.isArray(body.meta)) {
        metaJson = JSON.stringify(body.meta).slice(0, 400);
      }

      db.prepare(
        `INSERT INTO events (visitor_id, visitor_hash, event_type, target, meta_json)
         VALUES (?, ?, ?, ?, ?)`,
      ).run(visitorId, hashVisitor(req), eventType, target, metaJson);

      return res.status(204).end();
    },
  );

  const adminLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    keyGenerator: (req) => getClientIp(req),
    message: { error: "Too many admin requests" },
  });

  function requireAdminAuth(req, res, next) {
    res.setHeader("Cache-Control", "no-store");
    if (!adminToken) {
      return res
        .status(503)
        .json({ error: "ADMIN_TOKEN is not configured on the server" });
    }
    const authHeader = req.get("authorization") || "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";
    if (!timingSafeTokenMatch(token, adminToken)) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    return next();
  }

  app.get("/api/admin/stats", adminLimiter, requireAdminAuth, (_req, res) => {
    return res.json(buildAdminStats());
  });

  app.post(
    "/api/admin/send-digest",
    adminLimiter,
    requireAdminAuth,
    async (_req, res) => {
      const result = await sendDailyDigest();
      if (!result.sent) {
        return res.status(503).json({
          error: result.reason || "Telegram reports bot failed or unconfigured",
        });
      }
      return res.json({ ok: true, digest: result.digest });
    },
  );

  function formatCalBookingMessage(eventData) {
    const triggerEvent =
      sanitizeText(eventData?.triggerEvent, 48).toUpperCase() || "UNKNOWN";
    if (triggerEvent === "PING") {
      return "✅ Cal.com webhook connected! Bookings Mi9T bot is live.";
    }

    const payload =
      eventData?.payload && typeof eventData.payload === "object"
        ? eventData.payload
        : {};
    const headers = {
      BOOKING_CREATED: "📅 New Cal.com Booking",
      BOOKING_RESCHEDULED: "🔄 Cal.com Booking Rescheduled",
      BOOKING_CANCELLED: "❌ Cal.com Booking Cancelled",
      BOOKING_REJECTED: "⛔ Cal.com Booking Rejected",
    };
    const lines = [headers[triggerEvent] || `📅 Cal.com Event: ${triggerEvent}`];

    const title = sanitizeText(payload.title, 120);
    if (title) lines.push(`Title: ${title}`);

    const rawStartTime = sanitizeText(payload.startTime, 64);
    if (rawStartTime) {
      const parsedDate = new Date(rawStartTime);
      let formattedWhen = rawStartTime;
      if (!Number.isNaN(parsedDate.getTime())) {
        try {
          formattedWhen = `${new Intl.DateTimeFormat("en-GB", {
            timeZone: "Europe/Zagreb",
            weekday: "short",
            day: "2-digit",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          }).format(parsedDate)} (Pula)`;
        } catch {
          formattedWhen = rawStartTime;
        }
      }
      lines.push(`When: ${formattedWhen}`);
    }

    const firstAttendee =
      Array.isArray(payload.attendees) &&
      payload.attendees[0] &&
      typeof payload.attendees[0] === "object"
        ? payload.attendees[0]
        : null;
    const attendeeName = sanitizeText(
      firstAttendee?.name ?? payload.responses?.name?.value,
      80,
    );
    const attendeeEmail = sanitizeText(
      firstAttendee?.email ?? payload.responses?.email?.value,
      120,
    );
    if (attendeeName || attendeeEmail) {
      lines.push(
        `Who: ${[attendeeName, attendeeEmail ? `<${attendeeEmail}>` : ""]
          .filter(Boolean)
          .join(" ")}`,
      );
    }

    const notes = sanitizeText(
      payload.additionalNotes ?? payload.responses?.notes?.value,
      240,
    );
    if (notes) lines.push(`Notes: ${notes}`);

    const reason = sanitizeText(
      payload.cancellationReason ?? payload.rescheduleReason,
      200,
    );
    if (reason) lines.push(`Reason: ${reason}`);

    const videoUrl = sanitizeHttpsUrl(payload.metadata?.videoCallUrl ?? "");
    if (videoUrl) lines.push(`Meeting: ${videoUrl}`);

    return lines.join("\n");
  }

  const calWebhookLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    keyGenerator: (req) => getClientIp(req),
    message: { error: "Too many webhook requests" },
  });

  app.post(
    "/api/webhooks/cal",
    calWebhookLimiter,
    express.raw({ type: ["application/json", "application/*+json"], limit: "64kb" }),
    async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      if (!calWebhookSecret) {
        return res
          .status(503)
          .json({ error: "CAL_WEBHOOK_SECRET is not configured on the server" });
      }
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ error: "Missing JSON webhook payload" });
      }

      const rawSig = (req.get("x-cal-signature-256") || "").trim();
      const receivedSig = rawSig.replace(/^sha256=/i, "").toLowerCase();
      const expectedSig = crypto
        .createHmac("sha256", calWebhookSecret)
        .update(req.body)
        .digest("hex");
      if (!timingSafeTokenMatch(receivedSig, expectedSig)) {
        return res.status(401).json({ error: "Invalid webhook signature" });
      }

      let parsed;
      try {
        parsed = JSON.parse(req.body.toString("utf8"));
      } catch {
        return res.status(400).json({ error: "Invalid JSON payload" });
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return res.status(400).json({ error: "Invalid JSON payload" });
      }

      const triggerEvent =
        sanitizeText(parsed.triggerEvent, 48).toUpperCase() || "UNKNOWN";
      const message = formatCalBookingMessage(parsed);

      let notified = false;
      try {
        notified = Boolean(await sendBookingAlert(message));
      } catch (err) {
        console.error("Bookings Telegram alert error:", err?.message || err);
      }

      return res.json({ ok: true, event: triggerEvent, notified });
    },
  );

  Sentry.setupExpressErrorHandler(app);

  app.use((err, _req, res, _next) => {
    console.error("Unhandled server error:", err);
    if (res.headersSent) return;
    res.status(500).json({ error: "Internal server error" });
  });

  return {
    app,
    db,
    pruneAnalytics,
    buildAdminStats,
    sendDailyDigest,
    handleTelegramUpdate,
    startTelegramAckPoller,
    flushTelemetrySamples,
    recordTelemetrySample,
    signingKeyFingerprint: signing.pubkeyFingerprint,
    close: () => {
      stopTelemetryPoller();
      if (sampleTimer !== null) {
        clearInterval(sampleTimer);
        sampleTimer = null;
      }
      if (flushTimer !== null) {
        clearInterval(flushTimer);
        flushTimer = null;
      }
      flushTelemetrySamples();
      eld.disable();
      pollerStopped = true;
      pollerAbortController?.abort();
      if (pollerRetryTimer !== null) {
        clearTimeout(pollerRetryTimer);
        pollerRetryTimer = null;
      }
      db.close();
    },
  };
}

const isMainModule =
  typeof process.argv[1] === "string" &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  const PORT = Number(process.env.PORT || 3000);
  const digestHour = Math.min(
    23,
    Math.max(0, Number(process.env.DIGEST_HOUR_LOCAL ?? 20)),
  );
  const digestTimeZone = process.env.DIGEST_TIMEZONE || "Europe/Zagreb";

  const { app, pruneAnalytics, sendDailyDigest, startTelegramAckPoller } =
    createApp();
  pruneAnalytics();
  startTelegramAckPoller();

  // Daily analytics retention pruning
  setInterval(() => {
    pruneAnalytics();
  }, 24 * 60 * 60 * 1000).unref();

  // Daily scheduled Telegram Bot #2 analytics digest
  let lastDigestDay = "";
  setInterval(() => {
    const { dayKey, hour } = getZonedDateHour(new Date(), digestTimeZone);
    if (hour === digestHour && lastDigestDay !== dayKey) {
      lastDigestDay = dayKey;
      void sendDailyDigest();
    }
  }, 60 * 1000).unref();

  app.listen(PORT, "127.0.0.1", () => {
    console.log(`Mi 9T server listening on http://127.0.0.1:${PORT}`);
  });
}
