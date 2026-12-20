import { create } from "zustand";
import type {
  CameraPhase,
  PingAckEvent,
  PingTraceEvent,
  PingTraceStage,
  PingTraceStatus,
  TelemetryConnectionStatus,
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
  data: TelemetryPayload | null;
  lastUpdatedAt: number | null;
  reconnectAttempt: number;
  cooldownDisplaySec: number;
  ipRateLimitMessage: string | null;
  activePingId: string | null;
  hardwareCameraPhase: HardwareActuatorPhase;
  pingTrace: PingTraceEvent[];
  pingAck: PingAckEvent | null;
  loadHistory: number[];
  eventLog: TelemetryLogEntry[];
  setStatus: (status: TelemetryConnectionStatus) => void;
  setFailoverMode: (failoverMode: boolean) => void;
  setReconnectAttempt: (attempt: number) => void;
  applyTelemetry: (payload: TelemetryPayload) => void;
  setCooldownDisplaySec: (seconds: number) => void;
  tickCooldown: () => void;
  setIpRateLimitMessage: (message: string | null) => void;
  beginPingTrace: (pingId: string) => void;
  appendPingTrace: (event: PingTraceEvent) => void;
  reconcilePingTrace: (pingId: string, events: PingTraceEvent[]) => void;
  applyPingAck: (event: PingAckEvent) => void;
  resetForTest: () => void;
}

const MAX_LOAD_HISTORY = 24;
const MAX_EVENT_LOG = 24;
let nextLogId = 1;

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
  data: null,
  lastUpdatedAt: null,
  reconnectAttempt: 0,
  cooldownDisplaySec: 0,
  ipRateLimitMessage: null,
  activePingId: null,
  hardwareCameraPhase: "idle",
  pingTrace: [],
  pingAck: null,
  loadHistory: [],
  eventLog: [],

  setStatus: (status) => set({ status }),

  setFailoverMode: (failoverMode) => set({ failoverMode }),

  setReconnectAttempt: (reconnectAttempt) => set({ reconnectAttempt }),

  applyTelemetry: (payload) =>
    set((state) => {
      const nextHistory = [...state.loadHistory, payload.loadAvg1m].slice(
        -MAX_LOAD_HISTORY,
      );
      let nextLog = state.eventLog;
      if (state.status !== "live") {
        nextLog = appendLog(
          nextLog,
          "SSE_CONNECTED",
          "Stream open on Xiaomi Mi 9T",
          "ok",
        );
      }
      nextLog = appendLog(
        nextLog,
        "SSE_TICK",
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
        status: "live",
        reconnectAttempt: 0,
        lastUpdatedAt: Date.now(),
        cooldownDisplaySec: Math.max(0, Math.ceil(payload.cooldownRemainingSec)),
        hardwareCameraPhase: nextCameraPhase,
        loadHistory: nextHistory,
        eventLog: nextLog,
      };
    }),

  setCooldownDisplaySec: (seconds) =>
    set({ cooldownDisplaySec: Math.max(0, Math.ceil(seconds)) }),

  tickCooldown: () =>
    set((state) =>
      state.cooldownDisplaySec > 0
        ? { cooldownDisplaySec: state.cooldownDisplaySec - 1 }
        : state,
    ),

  setIpRateLimitMessage: (ipRateLimitMessage) =>
    set((state) => ({
      ipRateLimitMessage,
      eventLog: ipRateLimitMessage
        ? appendLog(state.eventLog, "RATE_LIMIT", ipRateLimitMessage, "warn")
        : state.eventLog,
    })),

  beginPingTrace: (pingId) =>
    set((state) => ({
      activePingId: pingId,
      pingTrace: [],
      pingAck: null,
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
      if (event.pingId !== state.activePingId) {
        return {
          hardwareCameraPhase: nextGlobalPhase,
          eventLog: nextLog,
        };
      }
      return {
        hardwareCameraPhase: nextGlobalPhase,
        pingTrace: mergeTraceEvent(state.pingTrace, event),
        eventLog: nextLog,
      };
    }),

  reconcilePingTrace: (pingId, events) =>
    set((state) => {
      if (pingId !== state.activePingId || events.length === 0) return state;
      let merged = state.pingTrace;
      for (const event of events) {
        if (event.pingId === pingId) {
          merged = mergeTraceEvent(merged, event);
        }
      }
      return { pingTrace: merged };
    }),

  applyPingAck: (event) =>
    set((state) =>
      event.pingId === state.activePingId
        ? {
            pingAck: event,
            eventLog: appendLog(state.eventLog, "TELEGRAM_ACK", event.reply, "ok"),
          }
        : state,
    ),

  resetForTest: () =>
    set({
      status: "connecting",
      failoverMode: false,
      data: null,
      lastUpdatedAt: null,
      reconnectAttempt: 0,
      cooldownDisplaySec: 0,
      ipRateLimitMessage: null,
      activePingId: null,
      hardwareCameraPhase: "idle",
      pingTrace: [],
      pingAck: null,
      loadHistory: [],
      eventLog: [],
    }),
}));
