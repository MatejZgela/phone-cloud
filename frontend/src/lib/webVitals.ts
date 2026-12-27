export interface WebVitalsSnapshot {
  lcpMs: number | null;
  cls: number | null;
  inpMs: number | null;
  ttfbMs: number | null;
  jsTransferKb: number | null;
}

type Listener = (snapshot: WebVitalsSnapshot) => void;

const state: WebVitalsSnapshot = {
  lcpMs: null,
  cls: null,
  inpMs: null,
  ttfbMs: null,
  jsTransferKb: null,
};

const listeners = new Set<Listener>();
let initialized = false;

function emit(): void {
  const snap: WebVitalsSnapshot = { ...state };
  for (const listener of listeners) {
    listener(snap);
  }
}

function measureNavigationAndResources(): void {
  if (typeof performance === "undefined" || typeof performance.getEntriesByType !== "function") {
    return;
  }
  try {
    const navEntries = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    const nav = navEntries[0];
    if (nav && Number.isFinite(nav.responseStart) && nav.responseStart > 0) {
      state.ttfbMs = Math.round(nav.responseStart);
    }

    const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
    const jsBytes = resources
      .filter((r) => r.name.includes("/assets/") && r.name.endsWith(".js"))
      .reduce((sum, r) => sum + (r.transferSize || r.encodedBodySize || 0), 0);
    if (jsBytes > 0) {
      state.jsTransferKb = Number((jsBytes / 1024).toFixed(1));
    }
  } catch {
    // Timing API unavailable or restricted
  }
}

export function initWebVitals(): void {
  measureNavigationAndResources();
  if (initialized) return;
  initialized = true;

  if (typeof PerformanceObserver === "undefined") {
    return;
  }

  // LCP (buffered)
  try {
    const lcpObs = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const last = entries[entries.length - 1];
      if (last && Number.isFinite(last.startTime)) {
        state.lcpMs = Math.round(last.startTime);
        emit();
      }
    });
    lcpObs.observe({ type: "largest-contentful-paint", buffered: true });
  } catch {
    // Unsupported entry type
  }

  // Session-windowed CLS (ignoring hadRecentInput)
  try {
    let clsValue = 0;
    let sessionValue = 0;
    let sessionEntries: Array<{ startTime: number; duration: number; value: number }> = [];
    let observed = false;

    const clsObs = new PerformanceObserver((list) => {
      observed = true;
      for (const raw of list.getEntries()) {
        const entry = raw as PerformanceEntry & { value?: number; hadRecentInput?: boolean };
        if (entry.hadRecentInput || typeof entry.value !== "number" || !Number.isFinite(entry.value)) {
          continue;
        }
        const first = sessionEntries[0];
        const prev = sessionEntries[sessionEntries.length - 1];
        if (
          first &&
          prev &&
          entry.startTime - prev.startTime < 1000 &&
          entry.startTime - first.startTime < 5000
        ) {
          sessionValue += entry.value;
          sessionEntries.push({
            startTime: entry.startTime,
            duration: entry.duration,
            value: entry.value,
          });
        } else {
          sessionValue = entry.value;
          sessionEntries = [
            {
              startTime: entry.startTime,
              duration: entry.duration,
              value: entry.value,
            },
          ];
        }
        if (sessionValue > clsValue) {
          clsValue = sessionValue;
        }
      }
      if (observed) {
        state.cls = Number(clsValue.toFixed(4));
        emit();
      }
    });
    clsObs.observe({ type: "layout-shift", buffered: true });
    // If the browser supports layout-shift observation without errors and has buffered 0 shifts yet,
    // keep null until observer delivers or user interacts, unless entries already exist synchronously.
    if (typeof performance !== "undefined" && typeof performance.getEntriesByType === "function") {
      try {
        const existingShifts = performance.getEntriesByType("layout-shift");
        if (existingShifts.length > 0 && state.cls === null) {
          state.cls = Number(clsValue.toFixed(4));
        }
      } catch {
        // Ignore
      }
    }
  } catch {
    // Unsupported entry type
  }

  // INP approximation via buffered event timing
  try {
    let maxDuration = 0;
    const inpObs = new PerformanceObserver((list) => {
      for (const raw of list.getEntries()) {
        const entry = raw as PerformanceEntry & { interactionId?: number };
        if (
          typeof entry.duration === "number" &&
          Number.isFinite(entry.duration) &&
          (entry.interactionId === undefined || entry.interactionId > 0)
        ) {
          if (entry.duration > maxDuration) {
            maxDuration = entry.duration;
            state.inpMs = Math.round(maxDuration);
            emit();
          }
        }
      }
    });
    inpObs.observe({
      type: "event",
      buffered: true,
      durationThreshold: 40,
    } as PerformanceObserverInit);
  } catch {
    // Unsupported entry type
  }
}

export function getWebVitalsSnapshot(): WebVitalsSnapshot {
  measureNavigationAndResources();
  return { ...state };
}

export function subscribeWebVitals(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetWebVitalsForTest(): void {
  state.lcpMs = null;
  state.cls = null;
  state.inpMs = null;
  state.ttfbMs = null;
  state.jsTransferKb = null;
  initialized = false;
  listeners.clear();
}
