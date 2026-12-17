export function formatUptime(uptimeSec: number): string {
  const safe = Math.max(0, Math.floor(uptimeSec));
  const days = Math.floor(safe / 86400);
  const hours = Math.floor((safe % 86400) / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  if (days > 0) {
    return `${days}d ${String(hours).padStart(2, "0")}h ${String(minutes).padStart(2, "0")}m`;
  }
  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, "0")}m`;
  }
  return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
}

export function formatBatteryTemp(tempC: number | null): string {
  if (tempC === null || !Number.isFinite(tempC)) return "N/A";
  return `${tempC.toFixed(1)}°C`;
}

export function formatBatteryPct(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return "N/A";
  return `${Math.round(pct)}%`;
}

export function formatBatteryStatus(status: string): string {
  switch (status.toUpperCase()) {
    case "CHARGING":
      return "Charging";
    case "DISCHARGING":
      return "Discharging";
    case "FULL":
      return "Full";
    case "NOT_CHARGING":
      return "Plugged";
    case "UNAVAILABLE":
      return "Unavailable";
    default: {
      const normalized = status.trim().toLowerCase();
      if (!normalized) return "Unknown";
      return normalized.charAt(0).toUpperCase() + normalized.slice(1);
    }
  }
}

export function formatLoadAvg(loadAvg1m: number): string {
  if (!Number.isFinite(loadAvg1m)) return "0.00";
  return loadAvg1m.toFixed(2);
}

export function formatCooldown(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  if (safe >= 60) {
    const mins = Math.floor(safe / 60);
    const rem = safe % 60;
    return `${mins}m ${String(rem).padStart(2, "0")}s`;
  }
  return `${safe}s`;
}
