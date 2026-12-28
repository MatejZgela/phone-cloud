import crypto from "node:crypto";
import net from "node:net";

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

function expandIpv6Groups(ipv6) {
  let addr = ipv6.toLowerCase();
  // Handle embedded IPv4 tail (e.g. ::ffff:192.0.2.1 or 2001:db8::192.0.2.1)
  const lastColon = addr.lastIndexOf(":");
  const tail = lastColon >= 0 ? addr.slice(lastColon + 1) : "";
  if (net.isIP(tail) === 4) {
    const octets = tail.split(".").map((n) => Number(n));
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    addr = `${addr.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const halves = addr.split("::");
  if (halves.length > 2) return null;

  const left = halves[0] ? halves[0].split(":").filter(Boolean) : [];
  const right =
    halves.length === 2 && halves[1]
      ? halves[1].split(":").filter(Boolean)
      : [];

  let groups;
  if (halves.length === 2) {
    const missing = 8 - left.length - right.length;
    if (missing < 0) return null;
    groups = [...left, ...Array(missing).fill("0"), ...right];
  } else {
    if (left.length !== 8) return null;
    groups = left;
  }

  const parsed = groups.map((g) => Number.parseInt(g, 16));
  if (parsed.length !== 8 || parsed.some((n) => !Number.isInteger(n) || n < 0 || n > 0xffff)) {
    return null;
  }
  return parsed;
}

export function normalizeRateLimitIp(rawIp) {
  if (typeof rawIp !== "string") return "unknown";
  let ip = rawIp.trim();
  if (!ip) return "unknown";

  // Strip IPv6 zone ID (e.g. fe80::1%eth0)
  const zoneIdx = ip.indexOf("%");
  if (zoneIdx >= 0) {
    ip = ip.slice(0, zoneIdx);
  }

  // Strip IPv4-mapped IPv6 prefix (::ffff:1.2.3.4)
  if (/^::ffff:/i.test(ip)) {
    const mapped = ip.slice(7);
    if (net.isIP(mapped) === 4) return mapped;
  }

  const family = net.isIP(ip);
  if (family === 4) return ip;
  if (family === 6) {
    const groups = expandIpv6Groups(ip);
    if (!groups) return "unknown";
    // Also handle hex-form IPv4-mapped IPv6 (0:0:0:0:0:ffff:xxxx:xxxx)
    if (
      groups[0] === 0 &&
      groups[1] === 0 &&
      groups[2] === 0 &&
      groups[3] === 0 &&
      groups[4] === 0 &&
      groups[5] === 0xffff
    ) {
      const a = (groups[6] >> 8) & 0xff;
      const b = groups[6] & 0xff;
      const c = (groups[7] >> 8) & 0xff;
      const d = groups[7] & 0xff;
      return `${a}.${b}.${c}.${d}`;
    }
    const prefix = groups
      .slice(0, 4)
      .map((g) => g.toString(16))
      .join(":");
    return `${prefix}::/64`;
  }

  return "unknown";
}

function isLocalhostName(host) {
  const cleaned = String(host || "")
    .split(":")[0]
    .trim()
    .toLowerCase();
  return cleaned === "localhost" || cleaned === "127.0.0.1" || cleaned === "[::1]";
}

export function isAllowedPingOrigin(req, canonicalHost) {
  const secFetchSite = String(req.get("sec-fetch-site") || "")
    .trim()
    .toLowerCase();
  if (secFetchSite === "cross-site") {
    return false;
  }

  const origin = String(req.get("origin") || "").trim();
  if (!origin) {
    return true;
  }

  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return false;
  }

  const reqHost = String(req.get("host") || "").trim().toLowerCase();
  if (reqHost && parsed.host.toLowerCase() === reqHost) {
    return true;
  }

  const canonical = String(canonicalHost || "").trim().toLowerCase();
  if (
    canonical &&
    parsed.protocol === "https:" &&
    parsed.hostname.toLowerCase() === canonical
  ) {
    return true;
  }

  if (isLocalhostName(parsed.hostname) && isLocalhostName(reqHost)) {
    return true;
  }

  return false;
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
