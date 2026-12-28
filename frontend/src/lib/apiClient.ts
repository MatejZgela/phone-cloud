import { captureUnexpectedError } from "../instrument";
import {
  NOTE_MAX_LENGTH,
  SENDER_MAX_LENGTH,
  isPingQuota,
  isPingTraceEvent,
  isRecord,
  parseJsonSafely,
  type ActuationReceipt,
  type PingDeskRequest,
  type PingQuota,
  type PingTraceEvent,
} from "../types/api";

export type PingDeskResult =
  | {
      kind: "success";
      message: string;
      pingId?: string;
      telegramSent?: boolean;
      trace?: PingTraceEvent[];
      receipt?: ActuationReceipt;
      entryHash?: string;
      signatureB64?: string;
      pubkeyFingerprint?: string;
      ipQuota?: PingQuota;
    }
  | { kind: "cooldown"; error: string; retryAfterSec: number }
  | { kind: "ip_rate_limited"; error: string; ipQuota?: PingQuota }
  | { kind: "edge_failover"; error: string; timeout?: boolean }
  | { kind: "server_error"; error: string; detail?: string }
  | { kind: "network_error"; error: string };

function parseNonNegHeaderInt(headers: Headers, name: string): number | null {
  const raw = headers.get(name);
  if (raw === null || raw.trim() === "") return null;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function extractPingQuota(parsed: unknown, headers: Headers): PingQuota | undefined {
  if (isRecord(parsed) && isPingQuota(parsed.ipQuota)) {
    return parsed.ipQuota;
  }
  const limit = parseNonNegHeaderInt(headers, "RateLimit-Limit");
  const remaining = parseNonNegHeaderInt(headers, "RateLimit-Remaining");
  const resetSec = parseNonNegHeaderInt(headers, "RateLimit-Reset");
  if (limit !== null && limit >= 1 && remaining !== null && resetSec !== null) {
    return { limit, remaining, resetSec };
  }
  return undefined;
}

export async function pingDesk(
  payload: PingDeskRequest,
  signal?: AbortSignal,
): Promise<PingDeskResult> {
  const sanitized: PingDeskRequest = {
    sender: payload.sender?.trim().slice(0, SENDER_MAX_LENGTH) || undefined,
    note: payload.note?.trim().slice(0, NOTE_MAX_LENGTH) || undefined,
    traceId: payload.traceId?.trim() || undefined,
    intent: payload.intent === "hiring" ? "hiring" : undefined,
    lens: payload.lens?.trim().slice(0, 32) || undefined,
    briefCode: payload.briefCode?.trim().slice(0, 40) || undefined,
  };

  let response: Response;
  try {
    response = await fetch("/api/ping-desk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sanitized),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    return {
      kind: "network_error",
      error: "Could not reach the Mi 9T server. Check your connection and try again.",
    };
  }

  const rawText = await response.text().catch(() => "");
  const parsed = parseJsonSafely(rawText);
  const ipQuota = extractPingQuota(parsed, response.headers);

  if (response.ok) {
    if (isRecord(parsed) && parsed.ok === true && typeof parsed.message === "string") {
      const pingId = typeof parsed.pingId === "string" ? parsed.pingId : undefined;
      const telegramSent =
        typeof parsed.telegramSent === "boolean" ? parsed.telegramSent : undefined;
      const trace = Array.isArray(parsed.trace)
        ? parsed.trace.filter(isPingTraceEvent)
        : undefined;
      const entryHash = typeof parsed.entryHash === "string" ? parsed.entryHash : undefined;
      const signatureB64 =
        typeof parsed.signatureB64 === "string" ? parsed.signatureB64 : undefined;
      const pubkeyFingerprint =
        typeof parsed.pubkeyFingerprint === "string" ? parsed.pubkeyFingerprint : undefined;
      const receipt = isRecord(parsed.receipt)
        ? (parsed.receipt as unknown as ActuationReceipt)
        : undefined;
      return {
        kind: "success",
        message: parsed.message,
        pingId,
        telegramSent,
        trace,
        receipt,
        entryHash,
        signatureB64,
        pubkeyFingerprint,
        ...(ipQuota ? { ipQuota } : {}),
      };
    }
    return {
      kind: "success",
      message: "Camera raised on Matej’s desk in Pula!",
      ...(ipQuota ? { ipQuota } : {}),
    };
  }

  if (response.status === 429) {
    const errorMsg =
      isRecord(parsed) && typeof parsed.error === "string"
        ? parsed.error
        : "Desk camera rate limit active.";

    // server.js omits retryAfterSec on the per-IP express-rate-limit response
    if (
      isRecord(parsed) &&
      typeof parsed.retryAfterSec === "number" &&
      Number.isFinite(parsed.retryAfterSec) &&
      parsed.retryAfterSec > 0
    ) {
      return {
        kind: "cooldown",
        error: errorMsg,
        retryAfterSec: Math.max(1, Math.ceil(parsed.retryAfterSec)),
      };
    }

    return {
      kind: "ip_rate_limited",
      error: errorMsg,
      ...(ipQuota ? { ipQuota } : {}),
    };
  }

  const errorMsg =
    isRecord(parsed) && typeof parsed.error === "string"
      ? parsed.error
      : "Hardware trigger failed";

  if (
    (response.status === 503 && isRecord(parsed) && parsed.failover === true) ||
    (response.status === 504 && isRecord(parsed) && parsed.timeout === true)
  ) {
    return {
      kind: "edge_failover",
      error: errorMsg,
      timeout: response.status === 504 || Boolean(isRecord(parsed) && parsed.timeout === true),
    };
  }

  const detail =
    isRecord(parsed) && typeof parsed.detail === "string" ? parsed.detail : undefined;

  captureUnexpectedError(new Error(`POST /api/ping-desk failed (${response.status}): ${errorMsg}`), {
    status: response.status,
    ...(detail ? { detail } : {}),
  });

  return {
    kind: "server_error",
    error: errorMsg,
    detail,
  };
}
