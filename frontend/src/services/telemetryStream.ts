import { captureUnexpectedError } from "../instrument";
import { isEdgeFailoverDrill, isEdgeFailoverMode } from "../lib/failover";
import { useTelemetryStore } from "../stores/useTelemetryStore";
import {
  isPingAckEvent,
  isPingQuota,
  isPingTraceEvent,
  isPowerTransitionEvent,
  isTelemetryPayload,
  parseJsonSafely,
} from "../types/api";

const BASE_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 30_000;
const JITTER_MS = 400;
const SNAPSHOT_POLL_MS = 5000;

let activeSubscribers = 0;
let source: EventSource | null = null;
let pingTraceHandler: ((event: Event) => void) | null = null;
let pingAckHandler: ((event: Event) => void) | null = null;
let pingQuotaHandler: ((event: Event) => void) | null = null;
let powerTransitionHandler: ((event: Event) => void) | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let snapshotTimer: ReturnType<typeof setInterval> | null = null;
let cooldownTicker: ReturnType<typeof setInterval> | null = null;
let listenersAttached = false;
let attemptCount = 0;

export function computeBackoffMs(attempt: number, randomFn: () => number = Math.random): number {
  const exponential = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** Math.max(0, attempt));
  const jitter = Math.floor(randomFn() * JITTER_MS);
  return exponential + jitter;
}

function clearReconnectTimer(): void {
  if (reconnectTimer !== null) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function stopSnapshotPolling(): void {
  if (snapshotTimer !== null) {
    clearInterval(snapshotTimer);
    snapshotTimer = null;
  }
}

async function fetchSnapshotFallback(): Promise<boolean> {
  if (typeof fetch !== "function" || activeSubscribers <= 0) return false;
  try {
    const res = await fetch("/api/telemetry/snapshot", { cache: "no-store" });
    if (!res.ok) return false;
    const raw = await res.text();
    const parsed = parseJsonSafely(raw);
    if (!isTelemetryPayload(parsed)) return false;
    useTelemetryStore.getState().recordWireFrame("snapshot", raw);
    useTelemetryStore.getState().applyTelemetry(parsed, "snapshot");
    if (useTelemetryStore.getState().ipPingsLimit === null) {
      try {
        const statusRes = await fetch("/api/ping-status", { cache: "no-store" });
        if (statusRes.ok) {
          const statusRaw = await statusRes.text();
          const statusParsed = parseJsonSafely(statusRaw);
          if (isPingQuota(statusParsed)) {
            useTelemetryStore.getState().applyPingQuota(statusParsed);
          }
        }
      } catch {
        // Ignore optional ping-status fetch failures during snapshot fallback
      }
    }
    return true;
  } catch {
    return false;
  }
}

function startSnapshotPolling(): void {
  if (snapshotTimer !== null || activeSubscribers <= 0) return;
  snapshotTimer = setInterval(() => {
    if (activeSubscribers <= 0 || source !== null) {
      stopSnapshotPolling();
      return;
    }
    void fetchSnapshotFallback();
  }, SNAPSHOT_POLL_MS);
}

function closeEventSource(): void {
  if (source !== null) {
    if (typeof source.removeEventListener === "function") {
      if (pingTraceHandler) {
        source.removeEventListener("ping_trace", pingTraceHandler);
      }
      if (pingAckHandler) {
        source.removeEventListener("ping_ack", pingAckHandler);
      }
      if (pingQuotaHandler) {
        source.removeEventListener("ping_quota", pingQuotaHandler);
      }
      if (powerTransitionHandler) {
        source.removeEventListener("power_transition", powerTransitionHandler);
      }
    }
    pingTraceHandler = null;
    pingAckHandler = null;
    pingQuotaHandler = null;
    powerTransitionHandler = null;
    source.onmessage = null;
    source.onerror = null;
    source.close();
    source = null;
  }
}

function startCooldownTicker(): void {
  if (cooldownTicker !== null) return;
  cooldownTicker = setInterval(() => {
    const state = useTelemetryStore.getState();
    if (state.cooldownDisplaySec > 0 || state.ipRateLimitResetSec > 0) {
      state.tickCooldown();
    }
  }, 1000);
}

function stopCooldownTicker(): void {
  if (cooldownTicker !== null) {
    clearInterval(cooldownTicker);
    cooldownTicker = null;
  }
}

function scheduleReconnect(): void {
  clearReconnectTimer();
  if (activeSubscribers <= 0) return;

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    stopSnapshotPolling();
    useTelemetryStore.getState().setStatus("offline");
    return;
  }

  const currentStatus = useTelemetryStore.getState().status;
  if (currentStatus !== "snapshot") {
    useTelemetryStore.getState().setStatus("reconnecting");
  }
  useTelemetryStore.getState().setReconnectAttempt(attemptCount + 1);

  const delayMs = computeBackoffMs(attemptCount);
  attemptCount += 1;

  if (attemptCount >= 2 && snapshotTimer === null) {
    void fetchSnapshotFallback().then((ok) => {
      if (ok && source === null && activeSubscribers > 0) {
        startSnapshotPolling();
      }
    });
  }

  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectStream();
  }, delayMs);
}

function connectStream(): void {
  if (activeSubscribers <= 0 || source !== null) return;

  if (isEdgeFailoverMode()) {
    const failoverStore = useTelemetryStore.getState();
    failoverStore.setFailoverMode(true, isEdgeFailoverDrill());
    failoverStore.setStatus("offline");
    return;
  }

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    useTelemetryStore.getState().setStatus("offline");
    return;
  }

  const store = useTelemetryStore.getState();
  if (store.status !== "snapshot") {
    store.setStatus(attemptCount > 0 ? "reconnecting" : "connecting");
  }

  const nextSource = new EventSource("/api/telemetry");
  source = nextSource;

  nextSource.onmessage = (event: MessageEvent<string>) => {
    const parsed = parseJsonSafely(event.data);
    if (!isTelemetryPayload(parsed)) {
      captureUnexpectedError(new Error("Malformed SSE telemetry payload"), {
        rawLength: event.data.length,
      });
      return;
    }

    attemptCount = 0;
    stopSnapshotPolling();
    const s = useTelemetryStore.getState();
    s.recordWireFrame("message", event.data);
    s.applyTelemetry(parsed, "live");
  };

  if (typeof nextSource.addEventListener === "function") {
    pingTraceHandler = (event: Event) => {
      const data = (event as MessageEvent<string>).data;
      if (typeof data !== "string") return;
      const parsed = parseJsonSafely(data);
      if (isPingTraceEvent(parsed)) {
        const s = useTelemetryStore.getState();
        s.recordWireFrame("ping_trace", data);
        s.appendPingTrace(parsed);
      }
    };

    pingAckHandler = (event: Event) => {
      const data = (event as MessageEvent<string>).data;
      if (typeof data !== "string") return;
      const parsed = parseJsonSafely(data);
      if (isPingAckEvent(parsed)) {
        const s = useTelemetryStore.getState();
        s.recordWireFrame("ping_ack", data);
        s.applyPingAck(parsed);
      }
    };

    pingQuotaHandler = (event: Event) => {
      const data = (event as MessageEvent<string>).data;
      if (typeof data !== "string") return;
      const parsed = parseJsonSafely(data);
      if (isPingQuota(parsed)) {
        const s = useTelemetryStore.getState();
        s.recordWireFrame("ping_quota", data);
        s.applyPingQuota(parsed);
      }
    };

    powerTransitionHandler = (event: Event) => {
      const data = (event as MessageEvent<string>).data;
      if (typeof data !== "string") return;
      const parsed = parseJsonSafely(data);
      if (isPowerTransitionEvent(parsed)) {
        const s = useTelemetryStore.getState();
        s.recordWireFrame("power_transition", data);
        s.applyPowerTransition(parsed);
      }
    };

    nextSource.addEventListener("ping_trace", pingTraceHandler);
    nextSource.addEventListener("ping_ack", pingAckHandler);
    nextSource.addEventListener("ping_quota", pingQuotaHandler);
    nextSource.addEventListener("power_transition", powerTransitionHandler);
  }

  nextSource.onerror = () => {
    closeEventSource();
    scheduleReconnect();
  };
}

function handleBrowserOnline(): void {
  if (activeSubscribers <= 0) return;
  attemptCount = 0;
  clearReconnectTimer();
  stopSnapshotPolling();
  closeEventSource();
  connectStream();
}

function handleBrowserOffline(): void {
  clearReconnectTimer();
  stopSnapshotPolling();
  closeEventSource();
  useTelemetryStore.getState().setStatus("offline");
}

function attachNetworkListeners(): void {
  if (listenersAttached || typeof window === "undefined") return;
  window.addEventListener("online", handleBrowserOnline);
  window.addEventListener("offline", handleBrowserOffline);
  listenersAttached = true;
}

function detachNetworkListeners(): void {
  if (!listenersAttached || typeof window === "undefined") return;
  window.removeEventListener("online", handleBrowserOnline);
  window.removeEventListener("offline", handleBrowserOffline);
  listenersAttached = false;
}

export function acquireTelemetryStream(): () => void {
  activeSubscribers += 1;
  attachNetworkListeners();
  startCooldownTicker();
  connectStream();

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeSubscribers = Math.max(0, activeSubscribers - 1);

    if (activeSubscribers === 0) {
      clearReconnectTimer();
      stopSnapshotPolling();
      closeEventSource();
      detachNetworkListeners();
      stopCooldownTicker();
      attemptCount = 0;
    }
  };
}

export function resetTelemetryStreamForTest(): void {
  activeSubscribers = 0;
  clearReconnectTimer();
  stopSnapshotPolling();
  closeEventSource();
  detachNetworkListeners();
  stopCooldownTicker();
  attemptCount = 0;
}
