export type ChapterIndex = 0 | 1 | 2 | 3 | 4 | 5;
export type HardwareBeatIndex = 0 | 1 | 2 | 3;

export const CHAPTER_COUNT = 6;
export const HARDWARE_BEAT_COUNT = 4;

/** Target progress values inside Act I (0..1) for Chapters 01..04 */
export const BEAT_REST_PROGRESS: readonly [number, number, number, number] = [
  0, 0.375, 0.625, 0.89,
];

export interface BeatWindow {
  readonly fadeInStart: number;
  readonly fadeInEnd: number;
  readonly fadeOutStart: number;
  readonly fadeOutEnd: number;
}

/**
 * Disjoint 4-beat windows over Act I [0, 1] with pure breathing gaps at 0.25, 0.50, 0.75.
 * Beat 03 (Chapter 04) remains visible through p = 1.0 as Act I hands off cleanly to Act II.
 */
export const BEAT_WINDOWS: readonly [
  BeatWindow,
  BeatWindow,
  BeatWindow,
  BeatWindow,
] = [
  { fadeInStart: 0, fadeInEnd: 0, fadeOutStart: 0.19, fadeOutEnd: 0.23 },
  { fadeInStart: 0.27, fadeInEnd: 0.31, fadeOutStart: 0.44, fadeOutEnd: 0.48 },
  { fadeInStart: 0.52, fadeInEnd: 0.56, fadeOutStart: 0.69, fadeOutEnd: 0.73 },
  { fadeInStart: 0.77, fadeInEnd: 0.81, fadeOutStart: 1, fadeOutEnd: 1 },
];

export interface HardwareVisualVars {
  readonly chassisTxPct: number;
  readonly chassisScale: number;
  readonly hudOpacity: number;
  readonly explodeFactor: number;
  readonly cameraExtension: number;
  readonly climaxFactor: number;
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) {
    return x >= edge1 ? 1 : 0;
  }
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function computeBeatOpacity(progress: number, beat: HardwareBeatIndex): number {
  const p = clamp(progress, 0, 1);
  const w = BEAT_WINDOWS[beat];

  if (beat === 0) {
    if (p <= w.fadeOutStart) return 1;
    if (p >= w.fadeOutEnd) return 0;
    return 1 - smoothstep(w.fadeOutStart, w.fadeOutEnd, p);
  }

  if (beat === 3) {
    if (p <= w.fadeInStart) return 0;
    if (p >= w.fadeInEnd) return 1;
    return smoothstep(w.fadeInStart, w.fadeInEnd, p);
  }

  if (p <= w.fadeInStart || p >= w.fadeOutEnd) return 0;
  if (p < w.fadeInEnd) return smoothstep(w.fadeInStart, w.fadeInEnd, p);
  if (p > w.fadeOutStart) return 1 - smoothstep(w.fadeOutStart, w.fadeOutEnd, p);
  return 1;
}

export function computeBeatTranslateY(progress: number, beat: HardwareBeatIndex): number {
  const p = clamp(progress, 0, 1);
  const w = BEAT_WINDOWS[beat];

  if (beat === 0) {
    if (p <= w.fadeOutStart) return 0;
    return -10 * smoothstep(w.fadeOutStart, w.fadeOutEnd, p);
  }

  if (beat === 3) {
    if (p <= w.fadeInStart) return 14;
    if (p >= w.fadeInEnd) return 0;
    return 14 * (1 - smoothstep(w.fadeInStart, w.fadeInEnd, p));
  }

  if (p <= w.fadeInStart) return 14;
  if (p < w.fadeInEnd) return 14 * (1 - smoothstep(w.fadeInStart, w.fadeInEnd, p));
  if (p <= w.fadeOutStart) return 0;
  if (p < w.fadeOutEnd) return -10 * smoothstep(w.fadeOutStart, w.fadeOutEnd, p);
  return -10;
}

export function computeClimaxFactor(progress: number): number {
  const p = clamp(progress, 0, 1);
  if (p <= 0.73) return 0;
  if (p < 0.79) return smoothstep(0.73, 0.79, p);
  return 1;
}

export function getActiveHardwareBeat(progress: number): HardwareBeatIndex {
  const p = clamp(progress, 0, 1);
  if (p < 0.25) return 0;
  if (p < 0.5) return 1;
  if (p < 0.75) return 2;
  return 3;
}

export function computeHardwareVisuals(progress: number): HardwareVisualVars {
  const p = clamp(progress, 0, 1);

  const t01 = smoothstep(0.21, 0.29, p);
  const t12 = smoothstep(0.46, 0.54, p);
  const t23 = smoothstep(0.71, 0.79, p);

  let chassisTxPct = 0;
  let chassisScale = 1.0;

  if (p < 0.46) {
    chassisTxPct = lerp(0, -22, t01);
    chassisScale = lerp(1.0, 1.05, t01);
  } else if (p < 0.71) {
    chassisTxPct = lerp(-22, 22, t12);
    chassisScale = lerp(1.05, 0.96, t12);
  } else {
    chassisTxPct = lerp(22, -23, t23);
    chassisScale = lerp(0.96, 1.02, t23);
  }

  // Show live telemetry HUD on Beat 01 (partially) and zoomed on Beat 02
  const hudOpacity =
    p <= 0.23
      ? 1 - smoothstep(0.18, 0.23, p) * 0
      : p <= 0.48
        ? p < 0.44
          ? 1
          : 1 - smoothstep(0.44, 0.48, p)
        : p >= 0.74
          ? smoothstep(0.74, 0.79, p) * 0.85
          : 0;

  // Beat 03 exploded 4-node schematic
  const explodeFactor =
    p <= 0.48 || p >= 0.75
      ? 0
      : p < 0.54
        ? smoothstep(0.48, 0.54, p)
        : p > 0.69
          ? 1 - smoothstep(0.69, 0.75, p)
          : 1;

  // Pop-up camera peeks on Beat 01 (0.45) to showcase the motorized actuator, dips in Beat 02/03, rises to 1.0 in Beat 04
  let cameraExtension = 0.45;
  if (p < 0.25) {
    cameraExtension = lerp(0.45, 0.12, smoothstep(0.18, 0.25, p));
  } else if (p < 0.72) {
    cameraExtension = 0.12;
  } else {
    cameraExtension = lerp(0.12, 1.0, smoothstep(0.72, 0.8, p));
  }

  const climaxFactor = computeClimaxFactor(p);

  return {
    chassisTxPct,
    chassisScale,
    hudOpacity,
    explodeFactor,
    cameraExtension,
    climaxFactor,
  };
}

/** Map continuous progress [0, 1] onto a discrete step index [0..count-1] */
export function getSteppedIndex(progress: number, count: number): number {
  if (count <= 1) return 0;
  const p = clamp(progress, 0, 1);
  return Math.min(count - 1, Math.floor(p * count));
}

/** Compute rest scroll progress [0, 1] to center a specific discrete step */
export function getStepTargetProgress(index: number, count: number): number {
  if (count <= 1) return 0;
  const clamped = clamp(index, 0, count - 1);
  return (clamped + 0.35) / count;
}
