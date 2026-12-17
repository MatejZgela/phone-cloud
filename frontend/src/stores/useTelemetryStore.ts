import { create } from "zustand";
import type {
  PingAckEvent,
  PingTraceEvent,
  TelemetryConnectionStatus,
  TelemetryPayload,
} from "../types/api";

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

function mergeTraceEvent(list: PingTraceEvent[], event: PingTraceEvent): PingTraceEvent[] {
  const index = list.findIndex((item) => item.stage === event.stage);
  if (index >= 0) {
    const next = [...list];
    next[index] = event;
    return next;
  }
  return [...list, event];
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

  setStatus: (status) => set({ status }),

  setReconnectAttempt: (reconnectAttempt) => set({ reconnectAttempt }),

  applyTelemetry: (payload) =>
    set({
      data: payload,
      status: "live",
      reconnectAttempt: 0,
      lastUpdatedAt: Date.now(),
      cooldownDisplaySec: Math.max(0, Math.ceil(payload.cooldownRemainingSec)),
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
    set({
      activePingId: pingId,
      pingTrace: [],
      pingAck: null,
    }),

  appendPingTrace: (event) =>
    set((state) => {
      if (event.pingId !== state.activePingId) return state;
      return { pingTrace: mergeTraceEvent(state.pingTrace, event) };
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
    set((state) => (event.pingId === state.activePingId ? { pingAck: event } : state)),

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
    }),
}));
