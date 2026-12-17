import { describe, expect, it } from "vitest";
import {
  formatBatteryPct,
  formatBatteryStatus,
  formatBatteryTemp,
  formatCooldown,
  formatLoadAvg,
  formatUptime,
} from "../lib/format";
import { isTelemetryPayload, parseJsonSafely } from "../types/api";

describe("isTelemetryPayload", () => {
  it("accepts a complete telemetry payload", () => {
    const valid = {
      device: "Xiaomi Mi 9T (Snapdragon 730)",
      uptimeSec: 12345,
      loadAvg1m: 0.42,
      memUsedPct: 58,
      batteryPct: 80,
      batteryTempC: 33.4,
      batteryStatus: "CHARGING",
      totalPings: 7,
      cooldownRemainingSec: 0,
    };

    expect(isTelemetryPayload(valid)).toBe(true);
  });

  it("accepts null batteryPct and batteryTempC when termux-battery-status is unavailable", () => {
    const unavailable = {
      device: "Xiaomi Mi 9T (Snapdragon 730)",
      uptimeSec: 120,
      loadAvg1m: 0.1,
      memUsedPct: 45,
      batteryPct: null,
      batteryTempC: null,
      batteryStatus: "UNAVAILABLE",
      totalPings: 0,
      cooldownRemainingSec: 15,
    };

    expect(isTelemetryPayload(unavailable)).toBe(true);
  });

  it("rejects malformed or partial payloads", () => {
    expect(isTelemetryPayload(null)).toBe(false);
    expect(isTelemetryPayload([])).toBe(false);
    expect(isTelemetryPayload({ device: "Mi 9T" })).toBe(false);
    expect(
      isTelemetryPayload({
        device: "Mi 9T",
        uptimeSec: "120",
        loadAvg1m: 0.1,
        memUsedPct: 45,
        batteryPct: 80,
        batteryTempC: 31,
        batteryStatus: "CHARGING",
        totalPings: 1,
        cooldownRemainingSec: 0,
      }),
    ).toBe(false);
  });

  it("safely parses JSON strings without throwing", () => {
    expect(parseJsonSafely('{"ok":true}')).toEqual({ ok: true });
    expect(parseJsonSafely("not json")).toBeUndefined();
  });
});

describe("formatters", () => {
  it("formats nullable battery temperature and percentage cleanly", () => {
    expect(formatBatteryTemp(null)).toBe("N/A");
    expect(formatBatteryTemp(34.25)).toBe("34.3°C");
    expect(formatBatteryPct(null)).toBe("N/A");
    expect(formatBatteryPct(79.6)).toBe("80%");
  });

  it("formats battery status, load average, uptime, and cooldown", () => {
    expect(formatBatteryStatus("CHARGING")).toBe("Charging");
    expect(formatBatteryStatus("UNAVAILABLE")).toBe("Unavailable");
    expect(formatLoadAvg(0.4)).toBe("0.40");
    expect(formatUptime(45)).toBe("0m 45s");
    expect(formatUptime(3665)).toBe("1h 01m");
    expect(formatUptime(90061)).toBe("1d 01h 01m");
    expect(formatCooldown(42)).toBe("42s");
    expect(formatCooldown(65)).toBe("1m 05s");
  });
});
