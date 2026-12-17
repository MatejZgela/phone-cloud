import { useEffect } from "react";
import { useStageStore } from "../stores/useStageStore";

function queryMedia(query: string, fallback: boolean): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return fallback;
  }
  return window.matchMedia(query).matches;
}

export function getChromeHeightPx(): number {
  if (typeof document === "undefined") return 88;
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue("--chrome-height")
    .trim();
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 88;
}

export function useViewportModeSync(): {
  isPinnedMode: boolean;
  prefersReducedMotion: boolean;
} {
  const isPinnedMode = useStageStore((s) => s.isPinnedMode);
  const prefersReducedMotion = useStageStore((s) => s.prefersReducedMotion);
  const setViewportMode = useStageStore((s) => s.setViewportMode);

  useEffect(() => {
    const sync = () => {
      const desktop = queryMedia("(min-width: 1024px)", false);
      const reduced = queryMedia("(prefers-reduced-motion: reduce)", false);
      setViewportMode(desktop && !reduced, reduced);
    };

    sync();

    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }

    const desktopMql = window.matchMedia("(min-width: 1024px)");
    const motionMql = window.matchMedia("(prefers-reduced-motion: reduce)");

    desktopMql.addEventListener("change", sync);
    motionMql.addEventListener("change", sync);
    return () => {
      desktopMql.removeEventListener("change", sync);
      motionMql.removeEventListener("change", sync);
    };
  }, [setViewportMode]);

  return { isPinnedMode, prefersReducedMotion };
}
