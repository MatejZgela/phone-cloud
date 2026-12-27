import { execFile } from "node:child_process";
import { performance } from "node:perf_hooks";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export async function defaultGetBatteryStatus() {
  try {
    const { stdout } = await execFileAsync("termux-battery-status", [], {
      timeout: 3000,
    });
    const parsed = JSON.parse(stdout);
    return {
      percentage: typeof parsed?.percentage === "number" ? parsed.percentage : null,
      temperature: typeof parsed?.temperature === "number" ? parsed.temperature : null,
      status: typeof parsed?.status === "string" ? parsed.status : "UNAVAILABLE",
      health: typeof parsed?.health === "string" ? parsed.health : null,
      plugged: typeof parsed?.plugged === "string" ? parsed.plugged : null,
      currentUa:
        typeof parsed?.current === "number" && Number.isFinite(parsed.current)
          ? parsed.current
          : null,
    };
  } catch {
    return {
      percentage: null,
      temperature: null,
      status: "UNAVAILABLE",
      health: null,
      plugged: null,
      currentUa: null,
    };
  }
}

export async function sampleBatteryWithTimeout(getBatteryFn, timeoutMs = 1500) {
  if (typeof getBatteryFn !== "function") return null;
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(() => getBatteryFn()),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
        timer.unref?.();
      }),
    ]);
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function defaultTriggerPopupCamera(
  onStage,
  getBatteryFn,
  cachedPreBattery,
) {
  const preBattery = cachedPreBattery ?? null;
  const amStartedAt = performance.now();
  const { stdout = "" } = await execFileAsync(
    "am",
    [
      "start",
      "--activity-clear-task",
      "-a",
      "android.media.action.STILL_IMAGE_CAMERA_SECURE",
      "--ez",
      "android.intent.extra.USE_FRONT_CAMERA",
      "true",
      "--ei",
      "android.intent.extras.CAMERA_FACING",
      "1",
    ],
    { timeout: 10000 },
  );
  const amLaunchMs = Math.max(0, Math.round(performance.now() - amStartedAt));
  const amConfirmed = /Starting:\s*Intent/i.test(String(stdout));

  onStage?.(
    "MOTOR_UP",
    `am=${amConfirmed ? "confirmed" : "dispatched"} (${amLaunchMs}ms) · holding 3500ms`,
  );

  const waitStart = Date.now();
  let midBatteryPromise = null;
  const sampleTimer = setTimeout(() => {
    midBatteryPromise = sampleBatteryWithTimeout(getBatteryFn, 1500);
  }, 1200);
  sampleTimer.unref?.();

  await new Promise((resolve) => setTimeout(resolve, 3500));
  clearTimeout(sampleTimer);

  const midBattery = midBatteryPromise ? await midBatteryPromise : null;

  let currentDeltaMa = null;
  if (
    typeof preBattery?.currentUa === "number" &&
    Number.isFinite(preBattery.currentUa) &&
    typeof midBattery?.currentUa === "number" &&
    Number.isFinite(midBattery.currentUa)
  ) {
    const rawDeltaMa = (midBattery.currentUa - preBattery.currentUa) / 1000;
    currentDeltaMa = Math.abs(rawDeltaMa) >= 0.5 ? Number(rawDeltaMa.toFixed(1)) : null;
  }

  await execFileAsync(
    "am",
    [
      "start",
      "-a",
      "android.intent.action.MAIN",
      "-c",
      "android.intent.category.HOME",
    ],
    { timeout: 10000 },
  );
  onStage?.(
    "HOME_RETURN",
    `am start HOME dispatched · returning to launcher${
      currentDeltaMa !== null
        ? ` · Δ${currentDeltaMa > 0 ? "+" : ""}${currentDeltaMa}mA`
        : ""
    }`,
  );

  void Math.max(0, 3500 - (Date.now() - waitStart));

  return {
    amLaunchMs,
    amConfirmed,
    currentDeltaMa,
    batteryHealth:
      typeof midBattery?.health === "string"
        ? midBattery.health
        : preBattery?.health ?? null,
    batteryPlugged:
      typeof midBattery?.plugged === "string"
        ? midBattery.plugged
        : preBattery?.plugged ?? null,
  };
}

export function classifyPluggedState(battery) {
  if (!battery) return null;
  const plugged = String(battery.plugged || "").toUpperCase();
  const status = String(battery.status || "").toUpperCase();
  if (/AC|USB|WIRELESS/.test(plugged) || status === "CHARGING") {
    return "plugged";
  }
  if (plugged === "UNPLUGGED" || status === "DISCHARGING") {
    return "unplugged";
  }
  return null;
}

export function estimateUpsMetrics(battery) {
  const pct =
    typeof battery?.percentage === "number" && Number.isFinite(battery.percentage)
      ? Math.max(0, Math.min(100, battery.percentage))
      : null;
  const absCurrentUa =
    typeof battery?.currentUa === "number" &&
    Number.isFinite(battery.currentUa) &&
    Math.abs(battery.currentUa) > 10_000
      ? Math.abs(battery.currentUa)
      : null;

  const nominalVoltageV = 3.85;
  const nominalCapacityMwh = 4000 * nominalVoltageV; // 15,400 mWh Xiaomi Mi 9T cell
  const powerDrawMw = absCurrentUa
    ? Math.round((absCurrentUa / 1000) * nominalVoltageV)
    : null;
  const remainingMwh = pct !== null ? (pct / 100) * nominalCapacityMwh : null;

  let estHours = null;
  if (remainingMwh !== null && powerDrawMw !== null && powerDrawMw > 200) {
    estHours = Number(Math.max(0.5, Math.min(48, remainingMwh / powerDrawMw)).toFixed(1));
  } else if (pct !== null) {
    // Fallback conservative estimate (~1.0W idle Linux/Termux server draw)
    estHours = Number(Math.max(0.5, Math.min(24, (remainingMwh / 1000) * 0.9)).toFixed(1));
  }
  return { batteryPct: pct, powerDrawMw, estHours };
}
