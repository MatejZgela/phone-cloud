export const SENDER_MAX_LENGTH = 40;
export const NOTE_MAX_LENGTH = 120;
export const DEFAULT_COOLDOWN_SEC = 60;

export type TelemetryConnectionStatus =
  | "connecting"
  | "live"
  | "snapshot"
  | "reconnecting"
  | "offline";

export type CameraPhase =
  | "idle"
  | "intent_sent"
  | "motor_up"
  | "home_return"
  | "error";

export type PingIntent = "testing" | "hiring";

export type DeskStatus = "at_desk" | "coding" | "away" | "quiet";

export type PowerMode = "ac" | "ups";

export interface PowerTransitionEvent {
  mode: PowerMode;
  batteryPct: number | null;
  powerDrawMw?: number | null;
  estHours?: number | null;
  at: string;
}

export interface PopCount {
  pop: string;
  count: number;
}

export interface TelemetryPayload {
  device: string;
  uptimeSec: number;
  loadAvg1m: number;
  memUsedPct: number;
  memTotalGb?: number;
  batteryPct: number | null;
  batteryTempC: number | null;
  batteryStatus: string;
  batteryHealth?: string | null;
  batteryPlugged?: string | null;
  totalPings: number;
  cooldownRemainingSec: number;
  cameraBusy?: boolean;
  cameraPhase?: CameraPhase;
  activeStreams?: number;
  maxStreams?: number;
  activePops?: PopCount[];
  activePingPop?: string | null;
  recentLoadHistory?: number[];
  deskStatus?: DeskStatus;
  powerMode?: PowerMode;
  upsEstimateHours?: number | null;
  currentRpm?: number;
  peakRpm?: number;
  peakStreams?: number;
  peakAt?: string | null;
  mode?: "snapshot";
}

export interface PingDeskRequest {
  sender?: string;
  note?: string;
  traceId?: string;
  intent?: PingIntent;
  lens?: string;
  briefCode?: string;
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
  traceId?: string;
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
  publicReply?: string;
  ackedAt: string;
  ctaUrl?: string;
  ctaLabel?: string;
  ackSignatureB64?: string;
}

export interface ActuationReceipt {
  v: number;
  seq: number;
  pingId: string;
  ts: string;
  edgePop: string;
  amLaunchMs: number | null;
  amConfirmed: boolean | null;
  holdMs: number;
  totalMs: number;
  currentDeltaMa: number | null;
  batteryTempC: number | null;
  uptimeSec: number;
  prevHash: string;
}

export interface LedgerEntry {
  seq: number;
  pingId: string | null;
  edgePop: string;
  prevHash: string;
  entryHash: string;
  receipt: ActuationReceipt | null;
  receiptJson: string;
  signatureB64: string;
  ackedAt: string | null;
  ackSignatureB64: string | null;
}

export interface LedgerResponse {
  pubkeyFingerprint: string;
  keyStorage: string;
  entries: LedgerEntry[];
}

export interface ReceiptResponse {
  seq: number;
  pingId: string;
  edgePop: string;
  prevHash: string;
  entryHash: string;
  receipt: ActuationReceipt | null;
  receiptJson: string;
  signatureB64: string;
  ackedAt: string | null;
  ackSignatureB64: string | null;
  pubkeyFingerprint: string;
  publicJwk: JsonWebKey;
}

export interface TelemetryHistorySample {
  ts: number;
  loadAvg1m: number;
  memUsedPct: number;
  batteryPct: number | null;
  batteryTempC: number | null;
}

export interface BootEventEntry {
  id: number;
  startedAt: string;
  osUptimeSec: number;
  release: string | null;
  kind: string;
}

export interface TelemetryHistoryResponse {
  window: "24h" | "7d";
  samples: TelemetryHistorySample[];
  bootEvents: BootEventEntry[];
  pingTimestamps: string[];
}

export interface XrayResponse {
  node: string;
  edgePop: string;
  dbLatencyMs: number;
  totalServerMs: number;
  eventLoopLagMs: { p50: number; p99: number };
  heapUsedMb: number;
  heapLimitMb: number;
  sqlitePages: number;
  sqliteFreePages: number;
  sqliteSizeKb: number;
  activeStreams: number;
  maxStreams: number;
  activePops: PopCount[];
  nodeVersion: string;
  release: string;
}

export interface PingQuota {
  limit: number;
  remaining: number;
  resetSec: number;
}

export interface PingDeskSuccessResponse {
  ok: true;
  message: string;
  pingId?: string;
  telegramSent?: boolean;
  trace?: PingTraceEvent[];
  receipt?: ActuationReceipt;
  receiptJson?: string;
  entryHash?: string;
  prevHash?: string;
  signatureB64?: string;
  pubkeyFingerprint?: string;
  ipQuota?: PingQuota;
}

export interface PingDeskRateLimitResponse {
  error: string;
  retryAfterSec?: number;
  ipQuota?: PingQuota;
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

function isOptionalFiniteNumber(value: unknown): value is number | undefined {
  return value === undefined || isFiniteNumber(value);
}

function isNullableFiniteNumber(value: unknown): value is number | null {
  return value === null || isFiniteNumber(value);
}

function isOptionalNullableString(value: unknown): value is string | null | undefined {
  return value === undefined || value === null || typeof value === "string";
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

function isOptionalPopCounts(value: unknown): value is PopCount[] | undefined {
  if (value === undefined) return true;
  if (!Array.isArray(value)) return false;
  return value.every(
    (item) =>
      isRecord(item) &&
      typeof item.pop === "string" &&
      isFiniteNumber(item.count),
  );
}

function isOptionalNumberArray(value: unknown): value is number[] | undefined {
  if (value === undefined) return true;
  if (!Array.isArray(value)) return false;
  return value.every((item) => isFiniteNumber(item));
}

const DESK_STATUSES = new Set<string>(["at_desk", "coding", "away", "quiet"]);

export function isPowerTransitionEvent(value: unknown): value is PowerTransitionEvent {
  if (!isRecord(value)) return false;
  return (
    (value.mode === "ac" || value.mode === "ups") &&
    isNullableFiniteNumber(value.batteryPct) &&
    (value.powerDrawMw === undefined || isNullableFiniteNumber(value.powerDrawMw)) &&
    (value.estHours === undefined || isNullableFiniteNumber(value.estHours)) &&
    typeof value.at === "string"
  );
}

export function isTelemetryPayload(value: unknown): value is TelemetryPayload {
  if (!isRecord(value)) return false;

  return (
    typeof value.device === "string" &&
    isFiniteNumber(value.uptimeSec) &&
    isFiniteNumber(value.loadAvg1m) &&
    isFiniteNumber(value.memUsedPct) &&
    isOptionalFiniteNumber(value.memTotalGb) &&
    isNullableFiniteNumber(value.batteryPct) &&
    isNullableFiniteNumber(value.batteryTempC) &&
    typeof value.batteryStatus === "string" &&
    isOptionalNullableString(value.batteryHealth) &&
    isOptionalNullableString(value.batteryPlugged) &&
    isFiniteNumber(value.totalPings) &&
    isFiniteNumber(value.cooldownRemainingSec) &&
    isOptionalBoolean(value.cameraBusy) &&
    isOptionalCameraPhase(value.cameraPhase) &&
    isOptionalFiniteNumber(value.activeStreams) &&
    isOptionalFiniteNumber(value.maxStreams) &&
    isOptionalPopCounts(value.activePops) &&
    isOptionalNullableString(value.activePingPop) &&
    isOptionalNumberArray(value.recentLoadHistory) &&
    (value.deskStatus === undefined ||
      (typeof value.deskStatus === "string" && DESK_STATUSES.has(value.deskStatus))) &&
    (value.powerMode === undefined || value.powerMode === "ac" || value.powerMode === "ups") &&
    (value.upsEstimateHours === undefined || isNullableFiniteNumber(value.upsEstimateHours)) &&
    isOptionalFiniteNumber(value.currentRpm) &&
    isOptionalFiniteNumber(value.peakRpm) &&
    isOptionalFiniteNumber(value.peakStreams) &&
    isOptionalNullableString(value.peakAt) &&
    (value.mode === undefined || value.mode === "snapshot")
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
    (value.traceId === undefined || typeof value.traceId === "string") &&
    typeof value.stage === "string" &&
    PING_TRACE_STAGES.has(value.stage) &&
    typeof value.detail === "string" &&
    typeof value.status === "string" &&
    PING_TRACE_STATUSES.has(value.status) &&
    isFiniteNumber(value.elapsedMs) &&
    value.elapsedMs >= 0
  );
}

export function isSafeHttpsUrl(value: string | undefined): value is string {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function isPingQuota(value: unknown): value is PingQuota {
  if (!isRecord(value)) return false;
  return (
    isFiniteNumber(value.limit) &&
    value.limit >= 1 &&
    isFiniteNumber(value.remaining) &&
    value.remaining >= 0 &&
    isFiniteNumber(value.resetSec) &&
    value.resetSec >= 0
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
    typeof value.ackedAt === "string" &&
    (value.publicReply === undefined || typeof value.publicReply === "string") &&
    (value.ctaUrl === undefined ||
      (typeof value.ctaUrl === "string" && isSafeHttpsUrl(value.ctaUrl))) &&
    (value.ctaLabel === undefined || typeof value.ctaLabel === "string") &&
    (value.ackSignatureB64 === undefined || typeof value.ackSignatureB64 === "string")
  );
}

export function isXrayResponse(value: unknown): value is XrayResponse {
  if (!isRecord(value)) return false;
  return (
    typeof value.node === "string" &&
    typeof value.edgePop === "string" &&
    isFiniteNumber(value.dbLatencyMs) &&
    isFiniteNumber(value.totalServerMs) &&
    isRecord(value.eventLoopLagMs) &&
    isFiniteNumber(value.eventLoopLagMs.p50) &&
    isFiniteNumber(value.eventLoopLagMs.p99) &&
    isFiniteNumber(value.heapUsedMb) &&
    isFiniteNumber(value.heapLimitMb) &&
    isFiniteNumber(value.sqlitePages) &&
    isFiniteNumber(value.sqliteSizeKb) &&
    isFiniteNumber(value.activeStreams) &&
    isFiniteNumber(value.maxStreams)
  );
}

export function isTelemetryHistoryResponse(value: unknown): value is TelemetryHistoryResponse {
  if (!isRecord(value)) return false;
  return (
    (value.window === "24h" || value.window === "7d") &&
    Array.isArray(value.samples) &&
    Array.isArray(value.bootEvents) &&
    Array.isArray(value.pingTimestamps)
  );
}

export function parseJsonSafely(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}
