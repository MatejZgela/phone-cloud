import { create } from "zustand";
import type {
  PingAckEvent,
  PingTraceEvent,
  TelemetryConnectionStatus,
  TelemetryPayload,
} from "../types/api";

export interface TelemetryLogEntry {
  readonly id: number;
  readonly tag: string;
  readonly detail: string;
}

interface TelemetryState {
  status: TelemetryConnectionStatus;
  data: TelemetryPayload | null;
  lastUpdatedAt: number | null;
  reconnectAttempt: number;
  cooldownDisplaySec: number;
  ipRateLimitMessage: string | null;
  activePingId: string | null;
  pingTrace: PingTraceEvent[];
  pingAck: PingAckEvent | null;
  loadHistory: number[];
  eventLog: TelemetryLogEntry[];
  setStatus: (status: TelemetryConnectionStatus) => void;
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
const MAX_EVENT_LOG = 5;
let nextLogId = 1;

function mergeTraceEvent(list: PingTraceEvent[], event: PingTraceEvent): PingTraceEvent[] {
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
): TelemetryLogEntry[] {
  const entry: TelemetryLogEntry = { id: nextLogId++, tag, detail };
  return [entry, ...list].slice(0, MAX_EVENT_LOG);
}

export const useTelemetryStore = create<TelemetryState>((set) => ({
  status: "connecting",
  data: null,
  lastUpdatedAt: null,
  reconnectAttempt: 0,
  cooldownDisplaySec: 0,
  ipRateLimitMessage: null,
  activePingId: null,
  pingTrace: [],
  pingAck: null,
  loadHistory: [],
  eventLog: [],

  setStatus: (status) => set({ status }),

  setReconnectAttempt: (reconnectAttempt) => set({ reconnectAttempt }),

  applyTelemetry: (payload) =>
    set((state) => {
      const nextHistory = [...state.loadHistory, payload.loadAvg1m].slice(-MAX_LOAD_HISTORY);
      const nextLog = appendLog(
        state.eventLog,
        "SSE TICK",
        `load ${payload.loadAvg1m.toFixed(2)} · ram ${payload.memUsedPct}% · bat ${payload.batteryPct ?? "N/A"}%`,
      );
      return {
        data: payload,
        status: "live",
        reconnectAttempt: 0,
        lastUpdatedAt: Date.now(),
        cooldownDisplaySec: Math.max(0, Math.ceil(payload.cooldownRemainingSec)),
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

  setIpRateLimitMessage: (ipRateLimitMessage) => set({ ipRateLimitMessage }),

  beginPingTrace: (pingId) =>
    set((state) => ({
      activePingId: pingId,
      pingTrace: [],
      pingAck: null,
      eventLog: appendLog(state.eventLog, "ACTUATOR", "Dispatching /api/ping-desk"),
    })),

  appendPingTrace: (event) =>
    set((state) => {
      if (event.pingId !== state.activePingId) return state;
      return {
        pingTrace: mergeTraceEvent(state.pingTrace, event),
        eventLog: appendLog(state.eventLog, event.stage, event.detail),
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
            eventLog: appendLog(state.eventLog, "TELEGRAM ACK", event.reply),
          }
        : state,
    ),

  resetForTest: () =>
    set({
      status: "connecting",
      data: null,
      lastUpdatedAt: null,
      reconnectAttempt: 0,
      cooldownDisplaySec: 0,
      ipRateLimitMessage: null,
      activePingId: null,
      pingTrace: [],
      pingAck: null,
      loadHistory: [],
      eventLog: [],
    }),
}));
