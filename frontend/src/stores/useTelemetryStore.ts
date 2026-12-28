import { create } from "zustand";
import type {
  BootEventEntry,
  CameraPhase,
  DeskStatus,
  PingAckEvent,
  PingQuota,
  PingTraceEvent,
  PingTraceStage,
  PingTraceStatus,
  PowerMode,
  PowerTransitionEvent,
  TelemetryConnectionStatus,
  TelemetryHistorySample,
  TelemetryPayload,
} from "../types/api";

export type TelemetryLogTone = "info" | "ok" | "warn" | "error";

export interface TelemetryLogEntry {
  readonly id: number;
  readonly time: string;
  readonly tag: string;
  readonly detail: string;
  readonly tone: TelemetryLogTone;
}

export interface WireFrameEntry {
  readonly id: number;
  readonly time: string;
  readonly event: string;
  readonly bytes: number;
  readonly deltaMs: number | null;
  readonly preview: string;
}

export interface PublicAckNotice {
  readonly reply: string;
  readonly ackedAt: string;
}

export type HardwareActuatorPhase = CameraPhase;

export function deriveActuatorPhase(
  trace: readonly PingTraceEvent[],
): HardwareActuatorPhase {
  if (trace.length === 0) return "idle";
  const stages = new Set(trace.map((item) => item.stage));
  if (stages.has("ERROR")) return "error";
  if (stages.has("HOME_RETURN")) return "home_return";
  if (stages.has("MOTOR_UP")) return "motor_up";
  if (stages.has("INTENT_SENT")) return "intent_sent";
  return "idle";
}

function phaseFromTraceStage(stage: PingTraceStage): HardwareActuatorPhase | null {
  switch (stage) {
    case "INTENT_SENT":
      return "intent_sent";
    case "MOTOR_UP":
      return "motor_up";
    case "HOME_RETURN":
      return "home_return";
    case "TELEGRAM_OK":
    case "TELEGRAM_SKIP":
      return "idle";
    case "ERROR":
      return "error";
  }
}

function formatPulaTimestamp(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Zagreb",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(date);
  } catch {
    return date.toISOString().slice(11, 19);
  }
}

function toneFromTraceStatus(status: PingTraceStatus): TelemetryLogTone {
  switch (status) {
    case "ok":
      return "ok";
    case "warn":
      return "warn";
    case "error":
      return "error";
  }
}

interface TelemetryState {
  status: TelemetryConnectionStatus;
  failoverMode: boolean;
  failoverDrill: boolean;
  data: TelemetryPayload | null;
  lastUpdatedAt: number | null;
  reconnectAttempt: number;
  cooldownDisplaySec: number;
  ipRateLimitMessage: string | null;
  ipPingsLimit: number | null;
  ipPingsRemaining: number | null;
  ipRateLimitResetSec: number;
  activeTraceId: string | null;
  activePingId: string | null;
  hardwareCameraPhase: HardwareActuatorPhase;
  pingTrace: PingTraceEvent[];
  pingAck: PingAckEvent | null;
  pingAckDismissed: boolean;
  publicAckNotice: PublicAckNotice | null;
  loadHistory: number[];
  ramHistory: number[];
  tempHistory: number[];
  history24h: TelemetryHistorySample[];
  history7d: TelemetryHistorySample[];
  bootEvents: BootEventEntry[];
  pingTimestamps: string[];
  eventLog: TelemetryLogEntry[];
  wireFrames: WireFrameEntry[];
  cadenceMs: number | null;
  jitterMs: number | null;
  lastWireTickPerfMs: number | null;
  tickDeltasMs: number[];
  ssePulseSeq: number;
  deskStatus: DeskStatus | null;
  powerMode: PowerMode;
  powerTransition: PowerTransitionEvent | null;
  setStatus: (status: TelemetryConnectionStatus) => void;
  setFailoverMode: (failoverMode: boolean, failoverDrill?: boolean) => void;
  setReconnectAttempt: (attempt: number) => void;
  applyTelemetry: (payload: TelemetryPayload, nextStatus?: TelemetryConnectionStatus) => void;
  applyPowerTransition: (event: PowerTransitionEvent) => void;
  recordWireFrame: (event: string, raw: string) => void;
  setHistoryData: (
    windowKey: "24h" | "7d",
    samples: TelemetryHistorySample[],
    bootEvents: BootEventEntry[],
    pingTimestamps: string[],
  ) => void;
  setCooldownDisplaySec: (seconds: number) => void;
  tickCooldown: () => void;
  applyPingQuota: (quota: PingQuota) => void;
  setIpRateLimitMessage: (message: string | null, resetSec?: number) => void;
  beginPingTrace: (traceId: string) => void;
  appendPingTrace: (event: PingTraceEvent) => void;
  reconcilePingTrace: (serverPingId: string, events: PingTraceEvent[]) => void;
  applyPingAck: (event: PingAckEvent) => void;
  dismissPingAck: () => void;
  reopenPingAck: () => void;
  clearPublicAckNotice: () => void;
  resetForTest: () => void;
}

const MAX_LOAD_HISTORY = 24;
const MAX_EVENT_LOG = 24;
const MAX_WIRE_FRAMES = 30;
let nextLogId = 1;
let nextWireId = 1;

function mergeTraceEvent(
  list: PingTraceEvent[],
  event: PingTraceEvent,
): PingTraceEvent[] {
  const index = list.findIndex((item) => item.stage === event.stage);
  if (index >= 0) {
    const next = [...list];
    next[index] = event;
    return next;
  }
  return [...list, event];
}

function appendLog(
  list: TelemetryLogEntry[],
  tag: string,
  detail: string,
  tone: TelemetryLogTone = "info",
): TelemetryLogEntry[] {
  const entry: TelemetryLogEntry = {
    id: nextLogId++,
    time: formatPulaTimestamp(),
    tag,
    detail,
    tone,
  };
  return [entry, ...list].slice(0, MAX_EVENT_LOG);
}

export const useTelemetryStore = create<TelemetryState>((set) => ({
  status: "connecting",
  failoverMode: false,
  failoverDrill: false,
  data: null,
  lastUpdatedAt: null,
  reconnectAttempt: 0,
  cooldownDisplaySec: 0,
  ipRateLimitMessage: null,
  ipPingsLimit: null,
  ipPingsRemaining: null,
  ipRateLimitResetSec: 0,
  activeTraceId: null,
  activePingId: null,
  hardwareCameraPhase: "idle",
  pingTrace: [],
  pingAck: null,
  pingAckDismissed: false,
  publicAckNotice: null,
  loadHistory: [],
  ramHistory: [],
  tempHistory: [],
  history24h: [],
  history7d: [],
  bootEvents: [],
  pingTimestamps: [],
  eventLog: [],
  wireFrames: [],
  cadenceMs: null,
  jitterMs: null,
  lastWireTickPerfMs: null,
  tickDeltasMs: [],
  ssePulseSeq: 0,
  deskStatus: null,
  powerMode: "ac",
  powerTransition: null,

  setStatus: (status) => set({ status }),

  setFailoverMode: (failoverMode, failoverDrill = false) =>
    set({ failoverMode, failoverDrill }),

  setReconnectAttempt: (reconnectAttempt) => set({ reconnectAttempt }),

  applyPowerTransition: (event) =>
    set((state) => ({
      powerMode: event.mode,
      powerTransition: event,
      eventLog: appendLog(
        state.eventLog,
        event.mode === "ups" ? "UPS_ACTIVE" : "AC_RESTORED",
        event.mode === "ups"
          ? `AC power lost — running on battery${event.batteryPct !== null ? ` (${Math.round(event.batteryPct)}%)` : ""}`
          : "AC power restored on Mi 9T",
        event.mode === "ups" ? "warn" : "ok",
      ),
    })),

  applyTelemetry: (payload, nextStatus = "live") =>
    set((state) => {
      const baseLoad =
        state.loadHistory.length === 0 &&
        Array.isArray(payload.recentLoadHistory) &&
        payload.recentLoadHistory.length > 0
          ? payload.recentLoadHistory
          : state.loadHistory;
      const nextHistory = [...baseLoad, payload.loadAvg1m].slice(-MAX_LOAD_HISTORY);
      const nextRamHistory = [...state.ramHistory, payload.memUsedPct].slice(
        -MAX_LOAD_HISTORY,
      );
      const nextTempHistory =
        payload.batteryTempC !== null
          ? [...state.tempHistory, payload.batteryTempC].slice(-MAX_LOAD_HISTORY)
          : state.tempHistory;

      let nextLog = state.eventLog;
      if (state.status !== nextStatus) {
        nextLog = appendLog(
          nextLog,
          nextStatus === "snapshot" ? "SNAPSHOT_MODE" : "SSE_CONNECTED",
          nextStatus === "snapshot"
            ? "High traffic fallback active (5s snapshot poll)"
            : "Stream open on Xiaomi Mi 9T",
          nextStatus === "snapshot" ? "warn" : "ok",
        );
      }
      nextLog = appendLog(
        nextLog,
        nextStatus === "snapshot" ? "SNAP_TICK" : "SSE_TICK",
        `load ${payload.loadAvg1m.toFixed(2)} · ram ${payload.memUsedPct}% · bat ${payload.batteryPct ?? "N/A"}%`,
        "info",
      );

      let nextCameraPhase = state.hardwareCameraPhase;
      if (payload.cameraPhase !== undefined) {
        nextCameraPhase = payload.cameraPhase;
      } else if (payload.cameraBusy === true) {
        nextCameraPhase =
          state.hardwareCameraPhase === "idle"
            ? "motor_up"
            : state.hardwareCameraPhase;
      } else if (payload.cameraBusy === false) {
        nextCameraPhase = "idle";
      }

      return {
        data: payload,
        status: nextStatus,
        reconnectAttempt: nextStatus === "live" ? 0 : state.reconnectAttempt,
        lastUpdatedAt: Date.now(),
        cooldownDisplaySec: Math.max(0, Math.ceil(payload.cooldownRemainingSec)),
        hardwareCameraPhase: nextCameraPhase,
        loadHistory: nextHistory,
        ramHistory: nextRamHistory,
        tempHistory: nextTempHistory,
        eventLog: nextLog,
        ssePulseSeq: state.ssePulseSeq + 1,
        deskStatus: payload.deskStatus ?? state.deskStatus,
        powerMode: payload.powerMode ?? state.powerMode,
      };
    }),

  recordWireFrame: (event, raw) =>
    set((state) => {
      const nowPerf =
        typeof performance !== "undefined" && typeof performance.now === "function"
          ? performance.now()
          : Date.now();
      const deltaMs =
        event === "message" && state.lastWireTickPerfMs !== null
          ? Math.max(0, Math.round(nowPerf - state.lastWireTickPerfMs))
          : null;
      const nextDeltas =
        deltaMs !== null && deltaMs > 200 && deltaMs < 15_000
          ? [...state.tickDeltasMs, deltaMs].slice(-12)
          : state.tickDeltasMs;
      let cadenceMs = state.cadenceMs;
      let jitterMs = state.jitterMs;
      if (nextDeltas.length > 0) {
        const mean = nextDeltas.reduce((a, b) => a + b, 0) / nextDeltas.length;
        const avgAbsDev =
          nextDeltas.reduce((acc, d) => acc + Math.abs(d - mean), 0) / nextDeltas.length;
        cadenceMs = Math.round(mean);
        jitterMs = Math.round(avgAbsDev);
      }
      const bytes =
        typeof TextEncoder !== "undefined"
          ? new TextEncoder().encode(raw).length
          : raw.length;
      const entry: WireFrameEntry = {
        id: nextWireId++,
        time: formatPulaTimestamp(),
        event,
        bytes,
        deltaMs,
        preview: raw.slice(0, 220),
      };
      return {
        wireFrames: [entry, ...state.wireFrames].slice(0, MAX_WIRE_FRAMES),
        lastWireTickPerfMs: event === "message" ? nowPerf : state.lastWireTickPerfMs,
        tickDeltasMs: nextDeltas,
        cadenceMs,
        jitterMs,
      };
    }),

  setHistoryData: (windowKey, samples, bootEvents, pingTimestamps) =>
    set((state) => ({
      ...(windowKey === "24h" ? { history24h: samples } : { history7d: samples }),
      bootEvents,
      pingTimestamps,
      loadHistory:
        state.loadHistory.length < 2 && samples.length >= 2
          ? samples.slice(-MAX_LOAD_HISTORY).map((s) => s.loadAvg1m)
          : state.loadHistory,
    })),

  setCooldownDisplaySec: (seconds) =>
    set({ cooldownDisplaySec: Math.max(0, Math.ceil(seconds)) }),

  tickCooldown: () =>
    set((state) => {
      const nextCooldown =
        state.cooldownDisplaySec > 0 ? state.cooldownDisplaySec - 1 : 0;
      const nextReset =
        state.ipRateLimitResetSec > 0 ? state.ipRateLimitResetSec - 1 : 0;
      const quotaExpired =
        state.ipRateLimitResetSec > 0 &&
        nextReset === 0 &&
        state.ipPingsRemaining === 0;
      if (
        nextCooldown === state.cooldownDisplaySec &&
        nextReset === state.ipRateLimitResetSec &&
        !quotaExpired
      ) {
        return state;
      }
      return {
        cooldownDisplaySec: nextCooldown,
        ipRateLimitResetSec: nextReset,
        ...(quotaExpired
          ? {
              ipPingsRemaining: state.ipPingsLimit,
              ipRateLimitMessage: null,
            }
          : {}),
      };
    }),

  applyPingQuota: (quota) =>
    set((state) => {
      const limit = Math.max(1, Math.floor(quota.limit));
      const remaining = Math.max(0, Math.floor(quota.remaining));
      const resetSec = Math.max(0, Math.ceil(quota.resetSec));
      return {
        ipPingsLimit: limit,
        ipPingsRemaining: remaining,
        ipRateLimitResetSec: resetSec,
        ipRateLimitMessage:
          remaining > 0
            ? null
            : (state.ipRateLimitMessage ??
              `Desk camera rate limit reached for this network (${limit} pings / 15 min).`),
      };
    }),

  setIpRateLimitMessage: (ipRateLimitMessage, resetSec) =>
    set((state) => ({
      ipRateLimitMessage,
      ...(ipRateLimitMessage !== null
        ? {
            ipPingsRemaining: 0,
            ...(resetSec !== undefined
              ? { ipRateLimitResetSec: Math.max(0, Math.ceil(resetSec)) }
              : {}),
          }
        : {}),
      eventLog: ipRateLimitMessage
        ? appendLog(state.eventLog, "RATE_LIMIT", ipRateLimitMessage, "warn")
        : state.eventLog,
    })),

  beginPingTrace: (traceId) =>
    set((state) => ({
      activeTraceId: traceId,
      activePingId: null,
      pingTrace: [],
      pingAck: null,
      pingAckDismissed: false,
      eventLog: appendLog(
        state.eventLog,
        "ACTUATOR",
        "Dispatching POST /api/ping-desk",
        "info",
      ),
    })),

  appendPingTrace: (event) =>
    set((state) => {
      const nextGlobalPhase =
        phaseFromTraceStage(event.stage) ?? state.hardwareCameraPhase;
      const nextLog = appendLog(
        state.eventLog,
        event.stage,
        `${event.detail} (+${Math.round(event.elapsedMs)}ms)`,
        toneFromTraceStatus(event.status),
      );
      const matchesPing =
        state.activePingId !== null && event.pingId === state.activePingId;
      const matchesTrace =
        state.activeTraceId !== null && event.traceId === state.activeTraceId;
      if (!matchesPing && !matchesTrace) {
        return {
          hardwareCameraPhase: nextGlobalPhase,
          eventLog: nextLog,
        };
      }
      return {
        activePingId: event.pingId,
        hardwareCameraPhase: nextGlobalPhase,
        pingTrace: mergeTraceEvent(state.pingTrace, event),
        eventLog: nextLog,
      };
    }),

  reconcilePingTrace: (serverPingId, events) =>
    set((state) => {
      if (!serverPingId) return state;
      let merged = state.pingTrace;
      for (const event of events) {
        if (event.pingId === serverPingId) {
          merged = mergeTraceEvent(merged, event);
        }
      }
      return {
        activePingId: serverPingId,
        pingTrace: merged,
      };
    }),

  applyPingAck: (event) =>
    set((state) => {
      const isMine = event.pingId === state.activePingId;
      if (isMine) {
        return {
          pingAck: event,
          pingAckDismissed: false,
          publicAckNotice: null,
          eventLog: appendLog(state.eventLog, "TELEGRAM_ACK", event.reply, "ok"),
        };
      }
      if (event.publicReply) {
        return {
          publicAckNotice: { reply: event.publicReply, ackedAt: event.ackedAt },
          eventLog: appendLog(state.eventLog, "TELEGRAM_ACK", event.publicReply, "ok"),
        };
      }
      return state;
    }),

  dismissPingAck: () => set({ pingAckDismissed: true }),

  reopenPingAck: () => set({ pingAckDismissed: false }),

  clearPublicAckNotice: () => set({ publicAckNotice: null }),

  resetForTest: () =>
    set({
      status: "connecting",
      failoverMode: false,
      failoverDrill: false,
      data: null,
      lastUpdatedAt: null,
      reconnectAttempt: 0,
      cooldownDisplaySec: 0,
      ipRateLimitMessage: null,
      ipPingsLimit: null,
      ipPingsRemaining: null,
      ipRateLimitResetSec: 0,
      activeTraceId: null,
      activePingId: null,
      hardwareCameraPhase: "idle",
      pingTrace: [],
      pingAck: null,
      pingAckDismissed: false,
      publicAckNotice: null,
      loadHistory: [],
      ramHistory: [],
      tempHistory: [],
      history24h: [],
      history7d: [],
      bootEvents: [],
      pingTimestamps: [],
      eventLog: [],
      wireFrames: [],
      cadenceMs: null,
      jitterMs: null,
      lastWireTickPerfMs: null,
      tickDeltasMs: [],
      ssePulseSeq: 0,
      deskStatus: null,
      powerMode: "ac",
      powerTransition: null,
    }),
}));
