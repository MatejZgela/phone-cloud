import crypto from "node:crypto";

export const ALLOWED_EVENTS = new Set([
  "cv_download",
  "project_click",
  "external_link",
  "scroll_depth",
]);

export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const PING_ID_RE = /^[a-z0-9_-]{6,32}$/i;

export const BRIEF_CODE_RE = /^[a-z0-9-]{2,40}$/;

export const ALLOWED_LENSES = new Set([
  "all",
  "frontend",
  "fullstack",
  "product",
  "fde",
  "ai",
]);

export const LEGACY_LENS_ALIASES = {
  angular: "frontend",
  react: "frontend",
  mobile: "fde",
};

export function normalizeLens(value) {
  const raw = sanitizeText(value, 32).toLowerCase();
  if (ALLOWED_LENSES.has(raw)) return raw;
  if (raw in LEGACY_LENS_ALIASES) return LEGACY_LENS_ALIASES[raw];
  return "all";
}

export function sanitizeText(value, maxLen) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function escapeXml(value) {
  return escapeHtml(value);
}

export function formatCompactUptime(seconds) {
  const sec = Math.max(0, Math.floor(Number(seconds) || 0));
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export function parseCookies(cookieHeader) {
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

export function classifyDevice(userAgent) {
  const ua = (userAgent || "").toLowerCase();
  if (!ua) return "desktop";
  if (
    /bot|crawler|spider|slurp|bingpreview|curl|wget|httpie|headless|lighthouse|chatgpt-user|claude-user|perplexity-user|mistralai-user|anthropic-ai|google-extended|googleother|google-inspectiontool|meta-externalagent|meta-externalfetcher|facebookexternalhit/.test(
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

export function timingSafeTokenMatch(candidate, expected) {
  if (!candidate || !expected) return false;
  const a = crypto.createHash("sha256").update(candidate).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export function isHttpsRequest(req) {
  const forwarded = req.get("x-forwarded-proto");
  const proto = forwarded ? forwarded.split(",")[0]?.trim().toLowerCase() : "";
  return Boolean(req.secure || proto === "https");
}

export function formatCookie(name, value, maxAgeSec, secure) {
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

export function getUtcDayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function getZonedDateHour(date, timeZone) {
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

export function sanitizeHttpsUrl(value) {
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

export function extractEdgePop(req) {
  const cfRay = req.get("cf-ray");
  if (typeof cfRay !== "string") return "LOCAL";
  const match = cfRay.trim().match(/-([A-Za-z]{3})$/);
  return match ? match[1].toUpperCase() : "LOCAL";
}

export function getClientIp(req) {
  // Safe to trust CF-Connecting-IP solely because Express binds strictly to 127.0.0.1 behind Cloudflare Tunnel.
  const cfIp = req.get("cf-connecting-ip");
  const first = typeof cfIp === "string" ? cfIp.split(",")[0]?.trim() : "";
  return first || req.ip || req.socket?.remoteAddress || "unknown";
}

export function canonicalizeJson(value) {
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
