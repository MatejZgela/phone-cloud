import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  acquireTelemetryStream,
  computeBackoffMs,
  resetTelemetryStreamForTest,
} from "../services/telemetryStream";
import { useTelemetryStore } from "../stores/useTelemetryStore";

class MockEventSource {
  static instances: MockEventSource[] = [];
  readonly url: string;
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  private listeners = new Map<string, Set<(event: Event) => void>>();
  closed = false;

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: (event: Event) => void): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }

  removeEventListener(type: string, listener: (event: Event) => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  emitMessage(data: unknown): void {
    this.onmessage?.(new MessageEvent("message", { data: JSON.stringify(data) }));
  }

  emitNamedEvent(type: string, data: unknown): void {
    const event = new MessageEvent(type, { data: JSON.stringify(data) });
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }

  emitError(): void {
    this.onerror?.(new Event("error"));
  }

  close(): void {
    this.closed = true;
  }
}

describe("telemetryStream", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    MockEventSource.instances = [];
    useTelemetryStore.getState().resetForTest();
    resetTelemetryStreamForTest();
    vi.stubGlobal("EventSource", MockEventSource);
    Object.defineProperty(window.navigator, "onLine", {
      configurable: true,
      value: true,
    });
  });

  afterEach(() => {
    resetTelemetryStreamForTest();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("enforces a single EventSource socket across multiple subscribers and cleans up on last release", () => {
    const releaseA = acquireTelemetryStream();
    const releaseB = acquireTelemetryStream();

    expect(MockEventSource.instances).toHaveLength(1);
    expect(MockEventSource.instances[0]?.url).toBe("/api/telemetry");

    releaseA();
    expect(MockEventSource.instances[0]?.closed).toBe(false);

    releaseB();
    expect(MockEventSource.instances[0]?.closed).toBe(true);
  });

  it("updates store to live and syncs cooldownDisplaySec on valid SSE frame", () => {
    const release = acquireTelemetryStream();
    const instance = MockEventSource.instances[0];
    expect(instance).toBeDefined();

    instance?.emitMessage({
      device: "Xiaomi Mi 9T (Snapdragon 730)",
      uptimeSec: 500,
      loadAvg1m: 0.31,
      memUsedPct: 61,
      batteryPct: 80,
      batteryTempC: 32.5,
      batteryStatus: "CHARGING",
      totalPings: 3,
      cooldownRemainingSec: 18,
    });

    const state = useTelemetryStore.getState();
    expect(state.status).toBe("live");
    expect(state.data?.totalPings).toBe(3);
    expect(state.cooldownDisplaySec).toBe(18);

    vi.advanceTimersByTime(3000);
    expect(useTelemetryStore.getState().cooldownDisplaySec).toBe(15);

    release();
  });

  it("closes failed socket and reconnects with exponential backoff", () => {
    const release = acquireTelemetryStream();
    const first = MockEventSource.instances[0];
    expect(first).toBeDefined();

    first?.emitError();
    expect(first?.closed).toBe(true);
    expect(useTelemetryStore.getState().status).toBe("reconnecting");

    vi.advanceTimersByTime(1500);
    expect(MockEventSource.instances).toHaveLength(2);

    release();
  });

  it("pauses on browser offline event and reconnects immediately on online", () => {
    const release = acquireTelemetryStream();

    Object.defineProperty(window.navigator, "onLine", {
      configurable: true,
      value: false,
    });
    window.dispatchEvent(new Event("offline"));
    expect(useTelemetryStore.getState().status).toBe("offline");
    expect(MockEventSource.instances[0]?.closed).toBe(true);

    Object.defineProperty(window.navigator, "onLine", {
      configurable: true,
      value: true,
    });
    window.dispatchEvent(new Event("online"));
    expect(MockEventSource.instances).toHaveLength(2);

    release();
  });

  it("caps exponential backoff at 30 seconds plus jitter", () => {
    expect(computeBackoffMs(0, () => 0)).toBe(1000);
    expect(computeBackoffMs(2, () => 0)).toBe(4000);
    expect(computeBackoffMs(10, () => 0.5)).toBe(30200);
  });

  it("routes ping_trace and ping_ack SSE events only for the active pingId", () => {
    const release = acquireTelemetryStream();
    const instance = MockEventSource.instances[0];
    expect(instance).toBeDefined();

    useTelemetryStore.getState().beginPingTrace("trace-active-1");

    instance?.emitNamedEvent("ping_trace", {
      pingId: "ping-other-99",
      traceId: "trace-other-99",
      stage: "MOTOR_UP",
      detail: "Should be ignored",
      status: "ok",
      elapsedMs: 120,
    });
    expect(useTelemetryStore.getState().pingTrace).toHaveLength(0);
    expect(useTelemetryStore.getState().hardwareCameraPhase).toBe("motor_up");

    instance?.emitMessage({
      device: "Xiaomi Mi 9T (Snapdragon 730)",
      uptimeSec: 510,
      loadAvg1m: 0.31,
      memUsedPct: 61,
      batteryPct: 80,
      batteryTempC: 32.5,
      batteryStatus: "CHARGING",
      totalPings: 3,
      cooldownRemainingSec: 55,
      cameraBusy: false,
      cameraPhase: "idle",
    });
    expect(useTelemetryStore.getState().hardwareCameraPhase).toBe("idle");

    instance?.emitNamedEvent("ping_trace", {
      pingId: "ping-active-1",
      traceId: "trace-active-1",
      stage: "MOTOR_UP",
      detail: "Front camera active",
      status: "ok",
      elapsedMs: 185,
    });
    expect(useTelemetryStore.getState().activePingId).toBe("ping-active-1");
    expect(useTelemetryStore.getState().pingTrace).toHaveLength(1);
    expect(useTelemetryStore.getState().pingTrace[0]?.stage).toBe("MOTOR_UP");

    instance?.emitNamedEvent("ping_ack", {
      pingId: "ping-other-99",
      kind: "preset",
      label: "Wrong ping",
      reply: "Ignored",
      ackedAt: "2026-12-17T10:00:00.000Z",
    });
    expect(useTelemetryStore.getState().pingAck).toBeNull();

    instance?.emitNamedEvent("ping_ack", {
      pingId: "ping-active-1",
      kind: "custom",
      label: "Live reply from Matej in Pula",
      reply: "Waving from my desk!",
      ackedAt: "2026-12-17T10:00:05.000Z",
    });
    expect(useTelemetryStore.getState().pingAck?.reply).toBe("Waving from my desk!");

    release();
  });

  it("syncs ping_quota SSE events, counts down ipRateLimitResetSec, and restores quota at zero", () => {
    const release = acquireTelemetryStream();
    const instance = MockEventSource.instances[0];
    expect(instance).toBeDefined();

    instance?.emitNamedEvent("ping_quota", {
      limit: 2,
      remaining: 0,
      resetSec: 3,
    });

    const lockedState = useTelemetryStore.getState();
    expect(lockedState.ipPingsLimit).toBe(2);
    expect(lockedState.ipPingsRemaining).toBe(0);
    expect(lockedState.ipRateLimitResetSec).toBe(3);
    expect(lockedState.ipRateLimitMessage).toBeTruthy();

    vi.advanceTimersByTime(2000);
    expect(useTelemetryStore.getState().ipRateLimitResetSec).toBe(1);
    expect(useTelemetryStore.getState().ipPingsRemaining).toBe(0);

    vi.advanceTimersByTime(1000);
    const unlockedState = useTelemetryStore.getState();
    expect(unlockedState.ipRateLimitResetSec).toBe(0);
    expect(unlockedState.ipPingsRemaining).toBe(2);
    expect(unlockedState.ipRateLimitMessage).toBeNull();

    release();
  });
});
