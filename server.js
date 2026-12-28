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
import { pathToFileURL } from "node:url";
import { createAnalyticsService } from "./src/analytics.js";
import {
  getActiveBrief,
  initDatabase,
  listBriefsWithFunnel,
  loadOrCreateSigningKeyPair,
  pruneAnalyticsData,
} from "./src/db.js";
import {
  defaultGetBatteryStatus,
  defaultTriggerPopupCamera,
} from "./src/hardware-actuator.js";
import {
  LENS_OG_COPY,
  PROJECT_OG_COPY,
  renderBadgeSvg,
  renderInjectedHtml,
  renderTerminalDossier,
  shouldServeTerminalCard,
} from "./src/meta-renderer.js";
import {
  createTelegramService,
  defaultAnswerCallbackQuery,
  formatCalBookingMessage,
  sendTelegramMessage,
} from "./src/telegram-bot.js";
import { createTelemetryBroker } from "./src/telemetry-broker.js";
import {
  ALLOWED_EVENTS,
  BRIEF_CODE_RE,
  PING_ID_RE,
  UUID_RE,
  canonicalizeJson,
  classifyDevice,
  extractEdgePop,
  formatCompactUptime,
  formatCookie,
  getClientIp,
  getZonedDateHour,
  isAllowedPingOrigin,
  isHttpsRequest,
  normalizeLens,
  normalizeRateLimitIp,
  parseCookies,
  sanitizeHttpsUrl,
  sanitizeText,
  timingSafeTokenMatch,
} from "./src/utils.js";

export function createApp(options = {}) {
  const dbPath = options.dbPath ?? "pings.db";
  const publicDir = options.publicDir ?? path.resolve("public");
  const rawCooldown = Number(
    options.cooldownMs ?? process.env.CAMERA_COOLDOWN_MS ?? 60000,
  );
  const cooldownMs =
    Number.isFinite(rawCooldown) && rawCooldown > 0 ? rawCooldown : 60000;
  const rawDailyPingCap = Number(
    options.dailyPingCap ?? process.env.DAILY_PING_CAP ?? 120,
  );
  const dailyPingCap =
    Number.isFinite(rawDailyPingCap) && rawDailyPingCap >= 1
      ? Math.floor(rawDailyPingCap)
      : 120;
  const getRateLimitIp = (req) => normalizeRateLimitIp(getClientIp(req));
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
  const appRelease =
    sanitizeText(
      options.release ?? process.env.SENTRY_RELEASE ?? "phone-cloud@1.0.0",
      64,
    ) || "phone-cloud@1.0.0";
  const canonicalHost = (options.canonicalHost ?? "matejzgela.from.hr")
    .trim()
    .toLowerCase();
  const wwwHost = `www.${canonicalHost}`;

  const isMemoryDb = dbPath === ":memory:";
  const defaultKeyPath = isMemoryDb
    ? ":memory:"
    : path.join(path.dirname(path.resolve(dbPath)), "phone-cloud-ed25519.pem");
  const signingKeyPath = (
    options.signingKeyPath ?? process.env.SIGNING_KEY_PATH ?? defaultKeyPath
  ).trim();
  const signing = loadOrCreateSigningKeyPair(signingKeyPath, isMemoryDb);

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

  let telegramRef = null;
  const broker = createTelemetryBroker({
    db,
    getBatteryStatus,
    getActuatorState: () => ({
      cooldownRemainingSec: Math.max(
        0,
        Math.ceil((lastTriggerAt + cooldownMs - Date.now()) / 1000),
      ),
      cameraBusy,
      cameraPhase,
      activePingPop,
    }),
    getDeskStatus: () => telegramRef?.getDeskStatus() ?? "at_desk",
    maxSseClients: options.maxSseClients ?? 50,
    maxSsePerIp: options.maxSsePerIp ?? 4,
    disableHistorySampler: options.disableHistorySampler ?? false,
    appRelease,
  });

  telegramRef = createTelegramService({
    db,
    signing,
    bookingUrl,
    telegramPingToken,
    telegramReportsToken,
    telegramChatId,
    sendPingAlert,
    answerCallbackQuery,
    sendReportDigest,
    onPingAck: (payload) => broker.broadcastSseEvent("ping_ack", payload),
    onDeskStatusChange: () => {
      if (broker.sseClients.size > 0) {
        void broker.pollAndBroadcastTelemetry({ forceBattery: false });
      }
    },
  });

  const analytics = createAnalyticsService({
    db,
    retentionDays,
    getPeakSurge: broker.getPeakSurge,
  });

  function pruneAnalytics(days = retentionDays) {
    return pruneAnalyticsData(db, days);
  }

  async function sendDailyDigest() {
    if (!telegramReportsToken || !telegramChatId) {
      return {
        sent: false,
        reason: "TELEGRAM_REPORTS_BOT_TOKEN or TELEGRAM_CHAT_ID not configured",
      };
    }
    const stats = analytics.buildAdminStats();
    const digest = analytics.formatDigestText(stats);
    const ok = await sendReportDigest(digest);
    return { sent: ok, digest };
  }

  let cachedIndexHtml = null;
  let cachedIndexMtime = 0;
  function readIndexHtml() {
    const filePath = path.join(publicDir, "index.html");
    const stat = fs.statSync(filePath);
    if (!cachedIndexHtml || stat.mtimeMs !== cachedIndexMtime) {
      cachedIndexHtml = fs.readFileSync(filePath, "utf8");
      cachedIndexMtime = stat.mtimeMs;
    }
    return cachedIndexHtml;
  }

  function getLiveStatusSuffix() {
    const tel = broker.getLatestTelemetry();
    if (!tel) return "Live on Xiaomi Mi 9T · Pula, HR";
    const temp =
      tel.batteryTempC != null ? `${tel.batteryTempC.toFixed(1)}°C` : "N/A";
    const up = formatCompactUptime(tel.uptimeSec);
    return `Live on Mi 9T · ${temp} · ${up} up · ${tel.totalPings} pings`;
  }

  // Canonical host redirect
  app.use((req, res, next) => {
    const rawHost = String(req.get("host") || "")
      .split(":")[0]
      .trim()
      .toLowerCase();
    if (rawHost === wwwHost) {
      const rawUrl = req.originalUrl || "/";
      const safePath = /^\/(?![/\\])/.test(rawUrl) ? rawUrl : "/";
      const status = req.method === "GET" || req.method === "HEAD" ? 301 : 308;
      return res.redirect(status, `https://${canonicalHost}${safePath}`);
    }
    return next();
  });

  // Security headers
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

  // Main page loads: Tier-1 anonymous logging + curl ANSI dossier negotiation
  app.get(["/", "/index.html"], (req, res, next) => {
    broker.recordRequestHit();
    analytics.recordTier1Visit(req);
    res.setHeader("Vary", "User-Agent, Accept");
    if (req.path === "/" && shouldServeTerminalCard(req)) {
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      return res.send(
        renderTerminalDossier(
          broker.getLatestTelemetry(),
          broker.getPeakSurge(),
          canonicalHost,
        ),
      );
    }
    return next();
  });

  // Crawler-visible deep links with dynamic live OG tags
  app.get("/brief/:lens", (req, res, next) => {
    broker.recordRequestHit();
    const lens = normalizeLens(req.params.lens);
    analytics.recordTier1Visit(req, { lens });
    try {
      const copy = LENS_OG_COPY[lens] || LENS_OG_COPY.all;
      const html = renderInjectedHtml(readIndexHtml(), {
        title: copy.title,
        description: `${copy.description} (${getLiveStatusSuffix()})`,
        url: `https://${canonicalHost}/brief/${lens}`,
      });
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
      return res.send(html);
    } catch (err) {
      return next(err);
    }
  });

  app.get("/p/:slug", (req, res, next) => {
    broker.recordRequestHit();
    const slug = sanitizeText(req.params.slug, 64).toLowerCase();
    analytics.recordTier1Visit(req);
    try {
      const copy = PROJECT_OG_COPY[slug];
      const html = renderInjectedHtml(readIndexHtml(), {
        title: copy?.title || "Case Study — Matej Žgela",
        description: `${copy?.description || "Production engineering case study by Matej Žgela."} (${getLiveStatusSuffix()})`,
        url: `https://${canonicalHost}/p/${encodeURIComponent(slug)}`,
      });
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
      return res.send(html);
    } catch (err) {
      return next(err);
    }
  });

  app.get("/r/:pingId", (req, res, next) => {
    broker.recordRequestHit();
    const pingId = sanitizeText(req.params.pingId, 32);
    analytics.recordTier1Visit(req);
    try {
      const row = PING_ID_RE.test(pingId)
        ? db
            .prepare("SELECT id, edge_pop FROM pings WHERE ping_id = ? AND entry_hash IS NOT NULL")
            .get(pingId)
        : null;
      const html = renderInjectedHtml(readIndexHtml(), {
        title: row
          ? `Ed25519 Receipt #${row.id} — Xiaomi Mi 9T (Pula, HR)`
          : "Ed25519 Hardware Receipt — MatejOS",
        description: row
          ? `Verified physical pop-up camera actuation via [${row.edge_pop || "LOCAL"}] on Matej Žgela's 2019 Xiaomi Mi 9T. Zero visitor PII stored.`
          : "Tamper-evident Ed25519 hardware receipt from Matej Žgela's bare-metal Xiaomi Mi 9T.",
        url: `https://${canonicalHost}/r/${encodeURIComponent(pingId)}`,
      });
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
      return res.send(html);
    } catch (err) {
      return next(err);
    }
  });

  app.get("/for/:code", (req, res, next) => {
    broker.recordRequestHit();
    const code = sanitizeText(req.params.code, 40).toLowerCase();
    const brief = BRIEF_CODE_RE.test(code) ? getActiveBrief(db, code) : null;
    if (!brief) {
      return res.redirect(302, "/");
    }
    const lens = normalizeLens(brief.roleLens);
    analytics.recordTier1Visit(req, { briefCode: brief.code, lens });

    const deviceType = classifyDevice(req.get("user-agent"));
    if (deviceType !== "bot") {
      void telegramRef.notifyBriefOpened({
        code: brief.code,
        label: brief.label,
        city: sanitizeText(req.get("cf-ipcity"), 80),
        country: sanitizeText(req.get("cf-ipcountry"), 16),
        deviceType,
      });
    }

    try {
      const lensCopy = LENS_OG_COPY[lens] || LENS_OG_COPY.all;
      const html = renderInjectedHtml(readIndexHtml(), {
        title: `Matej Žgela — ${brief.label}`,
        description: `${lensCopy.description} (${getLiveStatusSuffix()})`,
        url: `https://${canonicalHost}/for/${encodeURIComponent(brief.code)}`,
        briefJson: {
          code: brief.code,
          label: brief.label,
          roleLens: lens,
          highlightProject: brief.highlightProject || null,
          note: brief.note || null,
        },
      });
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
      return res.send(html);
    } catch (err) {
      return next(err);
    }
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
    broker.recordRequestHit();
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

  const snapshotLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    keyGenerator: (req) => getClientIp(req),
    message: { error: "Snapshot rate limit exceeded" },
  });

  // Live GitHub README SVG telemetry badges
  app.get("/api/badge/:kind.svg", snapshotLimiter, async (req, res) => {
    const kind = sanitizeText(req.params.kind, 16).toLowerCase();
    let telemetry = broker.getLatestTelemetry();
    if (!telemetry) {
      telemetry = await broker.pollAndBroadcastTelemetry({ forceBattery: true });
    }
    res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
    return res.send(renderBadgeSvg(kind, telemetry, broker.getPeakSurge()));
  });

  app.get("/api/telemetry/snapshot", snapshotLimiter, async (_req, res) => {
    res.setHeader("Cache-Control", "public, max-age=5");
    const latest = broker.getLatestTelemetry();
    if (latest && Date.now() - broker.getLatestTelemetryAt() < 5000) {
      return res.json({
        ...broker.buildTelemetrySnapshot({
          percentage: latest.batteryPct,
          temperature: latest.batteryTempC,
          status: latest.batteryStatus,
          health: latest.batteryHealth ?? null,
          plugged: latest.batteryPlugged ?? null,
        }),
        mode: "snapshot",
      });
    }
    const snap = await broker.pollAndBroadcastTelemetry({ forceBattery: true });
    return res.json({ ...snap, mode: "snapshot" });
  });

  app.get("/api/telemetry/history", snapshotLimiter, (req, res) => {
    const windowKey = req.query?.window === "7d" ? "7d" : "24h";
    res.setHeader("Cache-Control", "public, max-age=60");
    return res.json(broker.getHistoryPayload(windowKey));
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
      activeStreams: broker.sseClients.size,
      maxStreams: broker.maxSseClients,
      activePops: broker.getActivePops(),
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

  // Zero-PII shareable Ed25519 actuation receipt
  app.get("/api/receipt/:pingId", snapshotLimiter, (req, res) => {
    res.setHeader("Cache-Control", "public, max-age=60");
    const pingId = sanitizeText(req.params.pingId, 32);
    if (!PING_ID_RE.test(pingId)) {
      return res.status(400).json({ error: "Invalid pingId" });
    }
    const row = db
      .prepare(
        `SELECT id, ping_id AS pingId, edge_pop AS edgePop, prev_hash AS prevHash,
                entry_hash AS entryHash, receipt_json AS receiptJson,
                signature_b64 AS signatureB64, acked_at AS ackedAt,
                ack_signature_b64 AS ackSignatureB64
         FROM pings
         WHERE ping_id = ? AND entry_hash IS NOT NULL AND receipt_json IS NOT NULL
         LIMIT 1`,
      )
      .get(pingId);
    if (!row) {
      return res.status(404).json({ error: "Receipt not found" });
    }
    let receipt = null;
    try {
      receipt = JSON.parse(row.receiptJson);
    } catch {
      receipt = null;
    }
    return res.json({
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
      pubkeyFingerprint: signing.pubkeyFingerprint,
      publicJwk: {
        ...signing.publicJwk,
        kid: signing.pubkeyFingerprint,
        alg: "EdDSA",
        use: "sig",
      },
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
    if (!broker.sseClients.has(res) || res.writableEnded) return;
    const quota = await getIpPingQuota(clientIp);
    if (!broker.sseClients.has(res) || res.writableEnded) return;
    try {
      res.write(`event: ping_quota\ndata: ${JSON.stringify(quota)}\n\n`);
    } catch {
      broker.removeSseClient(res);
    }
  }

  async function broadcastIpQuota(clientIp) {
    const quota = await getIpPingQuota(clientIp);
    const frame = `event: ping_quota\ndata: ${JSON.stringify(quota)}\n\n`;
    for (const client of broker.sseClients) {
      if (broker.sseClientIps.get(client) !== clientIp) continue;
      if (client.writableEnded) {
        broker.removeSseClient(client);
        continue;
      }
      try {
        client.write(frame);
      } catch {
        broker.removeSseClient(client);
      }
    }
  }

  app.get("/api/telemetry", (req, res) => {
    if (broker.sseClients.size >= broker.maxSseClients) {
      return res.status(503).json({
        error: "Telemetry stream capacity reached",
        snapshotUrl: "/api/telemetry/snapshot",
        activeStreams: broker.sseClients.size,
        maxStreams: broker.maxSseClients,
      });
    }
    const clientIp = getRateLimitIp(req);
    const ipCount = broker.sseCountByIp.get(clientIp) || 0;
    if (ipCount >= broker.maxSsePerIp) {
      return res
        .status(429)
        .json({ error: "Too many concurrent telemetry streams from this IP" });
    }

    const edgePop = extractEdgePop(req);
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    broker.sseClients.add(res);
    broker.sseClientIps.set(res, clientIp);
    broker.sseClientPops.set(res, edgePop);
    broker.sseCountByIp.set(clientIp, ipCount + 1);
    broker.startTelemetryPoller();

    const latest = broker.getLatestTelemetry();
    if (latest && Date.now() - broker.getLatestTelemetryAt() < 2500) {
      const immediate = broker.buildTelemetrySnapshot({
        percentage: latest.batteryPct,
        temperature: latest.batteryTempC,
        status: latest.batteryStatus,
        health: latest.batteryHealth ?? null,
        plugged: latest.batteryPlugged ?? null,
      });
      res.write(`data: ${JSON.stringify(immediate)}\n\n`);
      void sendIpQuotaToClient(res, clientIp);
    } else {
      void broker.pollAndBroadcastTelemetry({ forceBattery: true }).then(() =>
        sendIpQuotaToClient(res, clientIp),
      );
    }

    req.on("close", () => {
      broker.removeSseClient(res);
    });
  });

  const pingLimiter = rateLimit({
    windowMs: pingWindowMs,
    max: pingMaxPerWindow,
    standardHeaders: true,
    keyGenerator: (req) => getRateLimitIp(req),
    handler: (req, res) => {
      const clientIp = getRateLimitIp(req);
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
    const quota = await getIpPingQuota(getRateLimitIp(req));
    return res.json({
      ...quota,
      cooldownRemainingSec: Math.max(
        0,
        Math.ceil((lastTriggerAt + cooldownMs - Date.now()) / 1000),
      ),
    });
  });

  function getDailyPingsUsed() {
    const row = db
      .prepare("SELECT COUNT(*) AS count FROM pings WHERE date(created_at) = date('now')")
      .get();
    return Number(row?.count || 0);
  }

  function requireSameOriginJson(req, res, next) {
    if (!req.is("application/json")) {
      return res
        .status(415)
        .json({ error: "Content-Type must be application/json" });
    }
    if (!isAllowedPingOrigin(req, canonicalHost)) {
      return res
        .status(403)
        .json({ error: "Cross-origin desk ping requests are not allowed" });
    }
    return next();
  }

  function checkCameraCooldown(_req, res, next) {
    const waitMs = lastTriggerAt + cooldownMs - Date.now();
    if (cameraBusy || waitMs > 0) {
      return res.status(429).json({
        error: "Hardware motor cooling down",
        retryAfterSec: Math.max(1, Math.ceil(waitMs / 1000)),
      });
    }
    const dailyPingsUsed = getDailyPingsUsed();
    if (dailyPingsUsed >= dailyPingCap) {
      return res.status(429).json({
        error: `Daily hardware motor protection cap reached (${dailyPingCap} pings/day UTC). Please try again tomorrow.`,
        dailyCapReached: true,
        dailyPingsUsed,
        dailyPingCap,
      });
    }
    return next();
  }

  app.post(
    "/api/ping-desk",
    requireSameOriginJson,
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
      const clientIp = getRateLimitIp(req);
      const edgePop = extractEdgePop(req);
      activePingPop = edgePop;
      lastTriggerAt = now;
      const sender =
        sanitizeText(req.body?.sender, 40) || "Anonymous Recruiter";
      const note = sanitizeText(req.body?.note, 120);
      const intent = req.body?.intent === "hiring" ? "hiring" : "testing";
      const lens = req.body?.lens ? normalizeLens(req.body.lens) : null;
      const rawBrief = sanitizeText(req.body?.briefCode, 40).toLowerCase();
      const briefCode = BRIEF_CODE_RE.test(rawBrief) ? rawBrief : null;
      const city = sanitizeText(req.get("cf-ipcity"), 60);
      const country = sanitizeText(req.get("cf-ipcountry"), 12);

      // Always generate pingId server-side so client input never enters the permanent signed ledger.
      const pingId = crypto.randomBytes(8).toString("hex");
      const rawTraceId =
        typeof req.body?.traceId === "string" ? req.body.traceId.trim() : "";
      const traceId = PING_ID_RE.test(rawTraceId) ? rawTraceId : null;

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
          ...(traceId ? { traceId } : {}),
          stage,
          detail,
          status,
          elapsedMs: Math.max(0, Date.now() - startedAt),
        };
        trace.push(entry);
        seenStages.add(stage);
        broker.broadcastSseEvent("ping_trace", entry);
      };

      const alertPrefix = intent === "hiring" ? "[HIRING] " : "";
      const ctxParts = [
        [city, country].filter(Boolean).join(", "),
        lens && lens !== "all" ? `lens=${lens}` : "",
        briefCode ? `brief=${briefCode}` : "",
      ].filter(Boolean);
      const ctxSuffix = ctxParts.length > 0 ? `\n(${ctxParts.join(" · ")})` : "";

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
              `${alertPrefix}Desk Ping from ${sender}${note ? `: "${note}"` : ""}${ctxSuffix}`,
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
        if (broker.sseClients.size > 0) {
          void broker.pollAndBroadcastTelemetry({ forceBattery: false });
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
            broker.getLatestBatteryRaw(),
          )) || null;
        if (!seenStages.has("MOTOR_UP")) {
          emitTrace("MOTOR_UP", "Camera intent dispatched · holding 3500ms");
        }
        if (!seenStages.has("HOME_RETURN")) {
          emitTrace("HOME_RETURN", "am start HOME dispatched · returning to launcher");
        }

        const totalMs = Math.max(0, Date.now() - startedAt);
        const prevRow = db
          .prepare(
            "SELECT id, entry_hash FROM pings WHERE entry_hash IS NOT NULL ORDER BY id DESC LIMIT 1",
          )
          .get();
        const prevHash = prevRow?.entry_hash || "0".repeat(64);
        const insertRes = db
          .prepare("INSERT INTO pings (sender, note, ping_id, edge_pop) VALUES (?, ?, ?, ?)")
          .run(sender, note, pingId, edgePop);
        const seq = Number(insertRes.lastInsertRowid || 1);

        const latestTel = broker.getLatestTelemetry();
        const receipt = {
          v: 1,
          seq,
          pingId,
          ts: new Date().toISOString(),
          edgePop,
          amLaunchMs:
            typeof hwMeta?.amLaunchMs === "number" ? hwMeta.amLaunchMs : null,
          amConfirmed:
            typeof hwMeta?.amConfirmed === "boolean" ? hwMeta.amConfirmed : null,
          holdMs: 3500,
          totalMs,
          currentDeltaMa:
            typeof hwMeta?.currentDeltaMa === "number"
              ? hwMeta.currentDeltaMa
              : null,
          batteryTempC: latestTel?.batteryTempC ?? null,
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
          telegramRef.rememberTelegramMessage(telegramMessageId, pingId);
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
        if (broker.sseClients.size > 0) {
          void broker.pollAndBroadcastTelemetry({ forceBattery: false });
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
      ).run(visitorId, analytics.hashVisitor(req), eventType, target, metaJson);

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
    return res.json(analytics.buildAdminStats());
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

  app.get("/api/admin/briefs", adminLimiter, requireAdminAuth, (_req, res) => {
    return res.json({ briefs: listBriefsWithFunnel(db) });
  });

  app.post(
    "/api/admin/briefs",
    adminLimiter,
    requireAdminAuth,
    express.json({ limit: "4kb" }),
    (req, res) => {
      const code = sanitizeText(req.body?.code, 40).toLowerCase();
      if (!BRIEF_CODE_RE.test(code)) {
        return res.status(400).json({
          error: "Brief code must match /^[a-z0-9-]{2,40}$/",
        });
      }
      const label = sanitizeText(req.body?.label, 80);
      if (!label) {
        return res.status(400).json({ error: "Brief label is required" });
      }
      const roleLens = normalizeLens(req.body?.roleLens || "all");
      const highlightProject = sanitizeText(req.body?.highlightProject, 64) || null;
      const note = sanitizeText(req.body?.note, 160) || null;
      const rawDays = Number(req.body?.expiresDays ?? 30);
      const expiresDays =
        Number.isFinite(rawDays) && rawDays >= 1 && rawDays <= 180
          ? Math.floor(rawDays)
          : 30;
      const expiresAt = new Date(
        Date.now() + expiresDays * 86400 * 1000,
      ).toISOString();

      db.prepare(
        `INSERT INTO hiring_briefs (code, label, role_lens, highlight_project, note, expires_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(code) DO UPDATE SET
           label = excluded.label,
           role_lens = excluded.role_lens,
           highlight_project = excluded.highlight_project,
           note = excluded.note,
           expires_at = excluded.expires_at`,
      ).run(code, label, roleLens, highlightProject, note, expiresAt);

      return res.status(201).json({
        ok: true,
        code,
        label,
        roleLens,
        highlightProject,
        note,
        expiresAt,
        url: `https://${canonicalHost}/for/${code}`,
      });
    },
  );

  app.delete(
    "/api/admin/briefs/:code",
    adminLimiter,
    requireAdminAuth,
    (req, res) => {
      const code = sanitizeText(req.params.code, 40).toLowerCase();
      if (!BRIEF_CODE_RE.test(code)) {
        return res.status(400).json({ error: "Invalid brief code" });
      }
      db.prepare("DELETE FROM hiring_briefs WHERE code = ?").run(code);
      return res.json({ ok: true, code });
    },
  );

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
      const rawBriefCode = sanitizeText(
        parsed?.payload?.metadata?.briefCode ??
          parsed?.payload?.responses?.brief?.value ??
          "",
        40,
      ).toLowerCase();
      const safeBriefCode = BRIEF_CODE_RE.test(rawBriefCode)
        ? rawBriefCode
        : null;

      try {
        db.prepare(
          "INSERT INTO bookings (event_type, brief_code) VALUES (?, ?)",
        ).run(triggerEvent, safeBriefCode);
      } catch {
        // Non-fatal
      }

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
    buildAdminStats: analytics.buildAdminStats,
    sendDailyDigest,
    handleTelegramUpdate: telegramRef.handleTelegramUpdate,
    startTelegramAckPoller: telegramRef.startTelegramAckPoller,
    flushTelemetrySamples: broker.flushTelemetrySamples,
    recordTelemetrySample: broker.recordTelemetrySample,
    pollAndBroadcastTelemetry: broker.pollAndBroadcastTelemetry,
    signingKeyFingerprint: signing.pubkeyFingerprint,
    close: () => {
      broker.close();
      eld.disable();
      telegramRef.close();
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

  setInterval(() => {
    pruneAnalytics();
  }, 24 * 60 * 60 * 1000).unref();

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
