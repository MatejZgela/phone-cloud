import { create } from "zustand";
import type { ChapterIndex } from "../lib/scrollytelling";

type ChapterJumpHandler = (chapter: ChapterIndex) => void;

interface StageState {
  activeChapter: ChapterIndex;
  isClimax: boolean;
  isPinnedMode: boolean;
  prefersReducedMotion: boolean;
  hudVisible: boolean;
  jumpHandlers: Partial<Record<ChapterIndex, () => void>>;
  setActiveChapter: (chapter: ChapterIndex) => void;
  setIsClimax: (isClimax: boolean) => void;
  setViewportMode: (isPinnedMode: boolean, prefersReducedMotion: boolean) => void;
  setHudVisible: (visible: boolean) => void;
  registerChapterJump: (chapter: ChapterIndex, fn: (() => void) | null) => void;
  scrollToChapter: ChapterJumpHandler;
  resetForTest: () => void;
}

export const useStageStore = create<StageState>((set, get) => ({
  activeChapter: 0,
  isClimax: false,
  isPinnedMode: false,
  prefersReducedMotion: false,
  hudVisible: true,
  jumpHandlers: {},

  setActiveChapter: (activeChapter) =>
    set((state) => (state.activeChapter === activeChapter ? state : { activeChapter })),

  setIsClimax: (isClimax) =>
    set((state) => (state.isClimax === isClimax ? state : { isClimax })),

  setViewportMode: (isPinnedMode, prefersReducedMotion) =>
    set((state) =>
      state.isPinnedMode === isPinnedMode &&
      state.prefersReducedMotion === prefersReducedMotion
        ? state
        : { isPinnedMode, prefersReducedMotion },
    ),

  setHudVisible: (hudVisible) =>
    set((state) => (state.hudVisible === hudVisible ? state : { hudVisible })),

  registerChapterJump: (chapter, fn) =>
    set((state) => {
      const next = { ...state.jumpHandlers };
      if (fn) {
        next[chapter] = fn;
      } else {
        delete next[chapter];
      }
      return { jumpHandlers: next };
    }),

  scrollToChapter: (chapter) => {
    const handler = get().jumpHandlers[chapter];
    if (handler) {
      handler();
      return;
    }
    if (typeof document !== "undefined") {
      const fallbackIds: Record<ChapterIndex, string> = {
        0: "top",
        1: "telemetry-story",
        2: "architecture",
        3: "ping",
        4: "projects",
        5: "experience",
      };
      document.getElementById(fallbackIds[chapter])?.scrollIntoView({ behavior: "smooth" });
    }
  },

  resetForTest: () =>
    set({
      activeChapter: 0,
      isClimax: false,
      isPinnedMode: false,
      prefersReducedMotion: false,
      hudVisible: true,
      jumpHandlers: {},
    }),
}));
