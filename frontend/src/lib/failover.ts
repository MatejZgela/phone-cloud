export function isEdgeFailoverMode(): boolean {
  if (typeof document === "undefined") return false;
  return (
    document
      .querySelector('meta[name="phone-cloud-failover"]')
      ?.getAttribute("content") === "true"
  );
}

export function isEdgeFailoverDrill(): boolean {
  if (typeof document === "undefined") return false;
  return (
    document
      .querySelector('meta[name="phone-cloud-failover-drill"]')
      ?.getAttribute("content") === "true"
  );
}

let cachedArmedPromise: Promise<boolean> | null = null;

export function probeEdgeFailoverArmed(): Promise<boolean> {
  if (isEdgeFailoverMode() || isEdgeFailoverDrill()) {
    return Promise.resolve(true);
  }
  if (cachedArmedPromise) return cachedArmedPromise;
  if (typeof fetch !== "function") {
    return Promise.resolve(false);
  }
  cachedArmedPromise = fetch("/api/ping-status", {
    method: "GET",
    cache: "no-store",
  })
    .then((res) => res.headers.get("x-edge-failover-armed") === "true")
    .catch(() => false);
  return cachedArmedPromise;
}

export function resetFailoverProbeCacheForTest(): void {
  cachedArmedPromise = null;
}
