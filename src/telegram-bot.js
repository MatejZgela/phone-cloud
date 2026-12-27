import crypto from "node:crypto";
import { getNodeRecord, setNodeRecord } from "./db.js";
import {
  canonicalizeJson,
  sanitizeHttpsUrl,
  sanitizeText,
  timingSafeTokenMatch,
} from "./utils.js";

export async function sendTelegramMessage(token, chatId, text, extraBody = {}) {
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

export async function defaultAnswerCallbackQuery(token, callbackQueryId, text) {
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

export function formatCalBookingMessage(eventData) {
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

const DESK_COMMAND_MAP = {
  "/desk": { status: "at_desk", reply: "Desk presence set to: At Desk in Pula" },
  "/coding": { status: "coding", reply: "Desk presence set to: Coding (Pula)" },
  "/away": { status: "away", reply: "Desk presence set to: Away from Desk" },
  "/quiet": { status: "quiet", reply: "Desk presence set to: Quiet Hours" },
};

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

export function createTelegramService({
  db,
  signing,
  bookingUrl,
  telegramPingToken,
  telegramReportsToken,
  telegramChatId,
  sendPingAlert,
  answerCallbackQuery,
  sendReportDigest,
  onPingAck,
  onDeskStatusChange,
}) {
  const telegramMessageToPingId = new Map();
  const briefAlertLastSent = new Map();
  let pollerStopped = false;
  let pollerAbortController = null;
  let pollerRetryTimer = null;

  const storedDesk = getNodeRecord(db, "desk_status", null);
  let deskStatus =
    storedDesk && typeof storedDesk.status === "string"
      ? storedDesk.status
      : "at_desk";

  function getDeskStatus() {
    return deskStatus;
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

  async function notifyBriefOpened({ code, label, city, country, deviceType }) {
    if (!telegramReportsToken || !telegramChatId) return false;
    const now = Date.now();
    const lastSent = briefAlertLastSent.get(code) || 0;
    if (now - lastSent < 30 * 60 * 1000) {
      return false;
    }
    briefAlertLastSent.set(code, now);
    const loc = [city, country].filter(Boolean).join(", ") || "Unknown location";
    const text = `🎯 Brief Opened: ${code} (${label}) · ${loc} · ${deviceType || "desktop"}`;
    try {
      return Boolean(await sendReportDigest(text));
    } catch {
      return false;
    }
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
      if (!match) return { handled: false };

      const pingId = match[1];
      const presetKey = match[2].toLowerCase();
      if (presetKey === "book" && !bookingUrl) return { handled: false };
      const reply = PRESET_ACK_REPLIES[presetKey];
      const existing = db
        .prepare("SELECT id, edge_pop FROM pings WHERE ping_id = ?")
        .get(pingId);
      if (!existing || !reply) return { handled: false };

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

      const popSuffix = existing.edge_pop
        ? ` to a ping via [${existing.edge_pop}]`
        : "";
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

      onPingAck?.(ackPayload);
      await answerCallbackQuery(
        cq.id,
        presetKey === "book"
          ? "Booking link sent live to visitor's browser!"
          : "Sent live to visitor's browser!",
      );
      return { handled: true, pingId, kind: "preset", presetKey };
    }

    const msg = update.message;
    if (msg && typeof msg === "object") {
      const fromId = String(msg.from?.id ?? "");
      const chatId = String(msg.chat?.id ?? "");
      if (
        !timingSafeTokenMatch(fromId, telegramChatId) ||
        !timingSafeTokenMatch(chatId, telegramChatId)
      ) {
        return { handled: false };
      }

      // Desk presence commands (/desk, /coding, /away, /quiet, /status)
      const rawText = sanitizeText(msg.text, 160);
      const commandToken = rawText.split(/\s+/)[0]?.toLowerCase().replace(/@\w+$/, "");
      if (!msg.reply_to_message && commandToken in DESK_COMMAND_MAP) {
        const entry = DESK_COMMAND_MAP[commandToken];
        deskStatus = entry.status;
        const updatedAt = new Date().toISOString();
        setNodeRecord(db, "desk_status", { status: deskStatus, updatedAt });
        onDeskStatusChange?.(deskStatus);
        try {
          await sendPingAlert(entry.reply, { kind: "desk_status" });
        } catch {
          // Non-fatal confirmation failure
        }
        return { handled: true, kind: "desk_status", deskStatus };
      }

      if (!msg.reply_to_message && commandToken === "/status") {
        try {
          await sendPingAlert(`Current desk status: ${deskStatus}`, {
            kind: "desk_status",
          });
        } catch {
          // Non-fatal
        }
        return { handled: true, kind: "status", deskStatus };
      }

      if (msg.reply_to_message) {
        const replyToMsgId = msg.reply_to_message.message_id;
        const pingId = telegramMessageToPingId.get(replyToMsgId);
        if (!pingId || !rawText) return { handled: false };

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
        ).run(ackedAt, rawText, ackSignatureB64, pingId);

        onPingAck?.({
          pingId,
          kind: "custom",
          label: "Live reply from Matej in Pula",
          reply: rawText,
          ackedAt,
          ackSignatureB64,
        });
        return { handled: true, pingId, kind: "custom" };
      }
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
            if (Number.isFinite(lastId)) offset = lastId + 1;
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
          if (!res.ok) throw new Error(`Telegram getUpdates HTTP ${res.status}`);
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

  return {
    getDeskStatus,
    rememberTelegramMessage,
    notifyBriefOpened,
    handleTelegramUpdate,
    startTelegramAckPoller,
    close: () => {
      pollerStopped = true;
      pollerAbortController?.abort();
      if (pollerRetryTimer !== null) {
        clearTimeout(pollerRetryTimer);
        pollerRetryTimer = null;
      }
    },
  };
}
