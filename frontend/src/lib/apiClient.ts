import { captureUnexpectedError } from "../instrument";
import {
  NOTE_MAX_LENGTH,
  SENDER_MAX_LENGTH,
  isPingTraceEvent,
  isRecord,
  parseJsonSafely,
  type PingDeskRequest,
  type PingTraceEvent,
} from "../types/api";

export type PingDeskResult =
  | {
      kind: "success";
      message: string;
      pingId?: string;
      telegramSent?: boolean;
      trace?: PingTraceEvent[];
    }
  | { kind: "cooldown"; error: string; retryAfterSec: number }
  | { kind: "ip_rate_limited"; error: string }
  | { kind: "server_error"; error: string; detail?: string }
  | { kind: "network_error"; error: string };

export async function pingDesk(
  payload: PingDeskRequest,
  signal?: AbortSignal,
): Promise<PingDeskResult> {
  const sanitized: PingDeskRequest = {
    sender: payload.sender?.trim().slice(0, SENDER_MAX_LENGTH) || undefined,
    note: payload.note?.trim().slice(0, NOTE_MAX_LENGTH) || undefined,
    pingId: payload.pingId?.trim() || undefined,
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

  if (response.ok) {
    if (isRecord(parsed) && parsed.ok === true && typeof parsed.message === "string") {
      const pingId = typeof parsed.pingId === "string" ? parsed.pingId : undefined;
      const telegramSent =
        typeof parsed.telegramSent === "boolean" ? parsed.telegramSent : undefined;
      const trace = Array.isArray(parsed.trace)
        ? parsed.trace.filter(isPingTraceEvent)
        : undefined;
      return {
        kind: "success",
        message: parsed.message,
        pingId,
        telegramSent,
        trace,
      };
    }
    return {
      kind: "success",
      message: "Camera raised on Matej’s desk in Pula!",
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
    };
  }

  const errorMsg =
    isRecord(parsed) && typeof parsed.error === "string"
      ? parsed.error
      : "Hardware trigger failed";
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
