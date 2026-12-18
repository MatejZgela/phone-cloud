export const SENDER_MAX_LENGTH = 40;
export const NOTE_MAX_LENGTH = 120;
export const DEFAULT_COOLDOWN_SEC = 60;

export type TelemetryConnectionStatus =
  | "connecting"
  | "live"
  | "reconnecting"
  | "offline";

export type CameraPhase =
  | "idle"
  | "intent_sent"
  | "motor_up"
  | "home_return"
  | "error";

export interface TelemetryPayload {
  device: string;
  uptimeSec: number;
  loadAvg1m: number;
  memUsedPct: number;
  batteryPct: number | null;
  batteryTempC: number | null;
  batteryStatus: string;
  totalPings: number;
  cooldownRemainingSec: number;
  cameraBusy?: boolean;
  cameraPhase?: CameraPhase;
}

export interface PingDeskRequest {
  sender?: string;
  note?: string;
  pingId?: string;
}

export type PingTraceStage =
  | "INTENT_SENT"
  | "MOTOR_UP"
  | "HOME_RETURN"
  | "TELEGRAM_OK"
  | "TELEGRAM_SKIP"
  | "ERROR";

export type PingTraceStatus = "ok" | "warn" | "error";

export interface PingTraceEvent {
  pingId: string;
  stage: PingTraceStage;
  detail: string;
  status: PingTraceStatus;
  elapsedMs: number;
}

export interface PingAckEvent {
  pingId: string;
  kind: "preset" | "custom";
  label: string;
  reply: string;
  ackedAt: string;
}

export interface PingDeskSuccessResponse {
  ok: true;
  message: string;
  pingId?: string;
  telegramSent?: boolean;
  trace?: PingTraceEvent[];
}

export interface PingDeskRateLimitResponse {
  error: string;
  retryAfterSec?: number;
}

export interface PingDeskErrorResponse {
  error: string;
  detail?: string;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNullableFiniteNumber(value: unknown): value is number | null {
  return value === null || isFiniteNumber(value);
}

const CAMERA_PHASES = new Set<string>([
  "idle",
  "intent_sent",
  "motor_up",
  "home_return",
  "error",
]);

function isOptionalBoolean(value: unknown): value is boolean | undefined {
  return value === undefined || typeof value === "boolean";
}

function isOptionalCameraPhase(value: unknown): value is CameraPhase | undefined {
  return (
    value === undefined ||
    (typeof value === "string" && CAMERA_PHASES.has(value))
  );
}

export function isTelemetryPayload(value: unknown): value is TelemetryPayload {
  if (!isRecord(value)) return false;

  return (
    typeof value.device === "string" &&
    isFiniteNumber(value.uptimeSec) &&
    isFiniteNumber(value.loadAvg1m) &&
    isFiniteNumber(value.memUsedPct) &&
    isNullableFiniteNumber(value.batteryPct) &&
    isNullableFiniteNumber(value.batteryTempC) &&
    typeof value.batteryStatus === "string" &&
    isFiniteNumber(value.totalPings) &&
    isFiniteNumber(value.cooldownRemainingSec) &&
    isOptionalBoolean(value.cameraBusy) &&
    isOptionalCameraPhase(value.cameraPhase)
  );
}

const PING_TRACE_STAGES = new Set<string>([
  "INTENT_SENT",
  "MOTOR_UP",
  "HOME_RETURN",
  "TELEGRAM_OK",
  "TELEGRAM_SKIP",
  "ERROR",
]);

const PING_TRACE_STATUSES = new Set<string>(["ok", "warn", "error"]);

export function isPingTraceEvent(value: unknown): value is PingTraceEvent {
  if (!isRecord(value)) return false;

  return (
    typeof value.pingId === "string" &&
    value.pingId.length > 0 &&
    typeof value.stage === "string" &&
    PING_TRACE_STAGES.has(value.stage) &&
    typeof value.detail === "string" &&
    typeof value.status === "string" &&
    PING_TRACE_STATUSES.has(value.status) &&
    isFiniteNumber(value.elapsedMs) &&
    value.elapsedMs >= 0
  );
}

export function isPingAckEvent(value: unknown): value is PingAckEvent {
  if (!isRecord(value)) return false;

  return (
    typeof value.pingId === "string" &&
    value.pingId.length > 0 &&
    (value.kind === "preset" || value.kind === "custom") &&
    typeof value.label === "string" &&
    typeof value.reply === "string" &&
    typeof value.ackedAt === "string"
  );
}

export function parseJsonSafely(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}
