import { useEffect } from "react";
import { useConsentStore } from "../stores/useConsentStore";

export type AnalyticsEventType =
  | "cv_download"
  | "project_click"
  | "external_link"
  | "scroll_depth";

export function trackEvent(
  eventType: AnalyticsEventType,
  target: string,
  meta?: Record<string, string | number | boolean>,
): void {
  if (useConsentStore.getState().consent !== "accepted") return;

  const payload = JSON.stringify({
    eventType,
    target,
    ...(meta ? { meta } : {}),
  });

  if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
    const blob = new Blob([payload], { type: "text/plain" });
    navigator.sendBeacon("/api/event", blob);
    return;
  }

  void fetch("/api/event", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
    keepalive: true,
  }).catch(() => {});
}

const MILESTONES = [25, 50, 75, 100] as const;

export function useScrollMilestones(enabled: boolean): void {
  const consent = useConsentStore((s) => s.consent);

  useEffect(() => {
    if (!enabled || consent !== "accepted") return;

    const sent = new Set<number>();

    const handleScroll = () => {
      const doc = document.documentElement;
      const scrollable = doc.scrollHeight - window.innerHeight;
      if (scrollable <= 0) return;
      const pct = Math.min(100, Math.round((window.scrollY / scrollable) * 100));

      for (const milestone of MILESTONES) {
        if (pct >= milestone && !sent.has(milestone)) {
          sent.add(milestone);
          trackEvent("scroll_depth", String(milestone));
        }
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [enabled, consent]);
}
