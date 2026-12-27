import crypto from "node:crypto";
import { listBriefsWithFunnel } from "./db.js";
import {
  classifyDevice,
  getClientIp,
  getUtcDayKey,
  normalizeLens,
  parseCookies,
  sanitizeText,
  UUID_RE,
} from "./utils.js";

export function createAnalyticsService({ db, retentionDays, getPeakSurge }) {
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

  function recordTier1Visit(req, extra = {}) {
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
      const briefCode = extra.briefCode
        ? sanitizeText(extra.briefCode, 40)
        : null;
      const lens = extra.lens
        ? normalizeLens(extra.lens)
        : q.lens
          ? normalizeLens(q.lens)
          : null;

      db.prepare(
        `INSERT INTO visits (
          path, visitor_hash, returning_visitor_id, is_returning,
          country, city, region, timezone,
          referer, ref_param, utm_source, utm_medium, utm_campaign, device_type,
          brief_code, lens
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        briefCode,
        lens,
      );
    } catch (err) {
      console.error("Failed recording visit:", err.message);
    }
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
           COALESCE(NULLIF(brief_code, ''), NULLIF(ref_param, ''), NULLIF(utm_source, ''), NULLIF(referer, ''), 'Direct') AS source,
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
      briefFunnel: listBriefsWithFunnel(db),
      peakSurge: getPeakSurge(),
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

  return {
    hashVisitor,
    recordTier1Visit,
    buildAdminStats,
    formatDigestText,
  };
}
