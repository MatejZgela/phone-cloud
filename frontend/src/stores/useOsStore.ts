import { create } from "zustand";

export type OsScreen =
  | "home"
  | "about"
  | "telemetry"
  | "architecture"
  | "actuator"
  | "projects"
  | "experience"
  | "privacy";

export interface OsScreenMeta {
  readonly title: string;
}

export const OS_SCREEN_META: Record<OsScreen, OsScreenMeta> = {
  home: { title: "MatejOS" },
  about: { title: "About Matej" },
  telemetry: { title: "Telemetry" },
  architecture: { title: "Architecture" },
  actuator: { title: "Actuator" },
  projects: { title: "Case Studies" },
  experience: { title: "Experience" },
  privacy: { title: "Privacy & GDPR" },
};

const HASH_TO_SCREEN: Record<string, OsScreen> = {
  "#home": "home",
  "#about": "about",
  "#telemetry": "telemetry",
  "#architecture": "architecture",
  "#actuator": "actuator",
  "#ping": "actuator",
  "#projects": "projects",
  "#experience": "experience",
  "#privacy": "privacy",
};

export function parseOsScreenFromHash(hash: string): OsScreen {
  const normalized = hash.trim().toLowerCase();
  return HASH_TO_SCREEN[normalized] ?? "home";
}

function syncHashForScreen(screen: OsScreen): void {
  if (typeof window === "undefined") return;
  const targetHash = screen === "home" ? "" : `#${screen}`;
  const currentHash = window.location.hash;
  if (currentHash === targetHash) return;
  try {
    const url = `${window.location.pathname}${window.location.search}${targetHash}`;
    window.history.replaceState(null, "", url);
  } catch {
    // Ignore history restrictions in sandboxed environments
  }
}

interface OsState {
  currentScreen: OsScreen;
  history: OsScreen[];
  transitionDir: "forward" | "back";
  openApp: (screen: OsScreen) => void;
  goBack: () => void;
  goHome: () => void;
  syncFromHash: () => void;
  resetForTest: () => void;
}

export const useOsStore = create<OsState>((set, get) => ({
  currentScreen:
    typeof window !== "undefined" ? parseOsScreenFromHash(window.location.hash) : "home",
  history: [],
  transitionDir: "forward",

  openApp: (screen) => {
    const { currentScreen, history } = get();
    if (screen === currentScreen) return;
    if (screen === "home") {
      syncHashForScreen("home");
      set({ currentScreen: "home", history: [], transitionDir: "back" });
      return;
    }
    syncHashForScreen(screen);
    set({
      currentScreen: screen,
      history: [...history, currentScreen].slice(-10),
      transitionDir: "forward",
    });
  },

  goBack: () => {
    const { history } = get();
    if (history.length === 0) {
      syncHashForScreen("home");
      set({ currentScreen: "home", history: [], transitionDir: "back" });
      return;
    }
    const nextHistory = [...history];
    const previous = nextHistory.pop() ?? "home";
    syncHashForScreen(previous);
    set({
      currentScreen: previous,
      history: nextHistory,
      transitionDir: "back",
    });
  },

  goHome: () => {
    if (get().currentScreen === "home") return;
    syncHashForScreen("home");
    set({
      currentScreen: "home",
      history: [],
      transitionDir: "back",
    });
  },

  syncFromHash: () => {
    if (typeof window === "undefined") return;
    const screen = parseOsScreenFromHash(window.location.hash);
    set((state) =>
      state.currentScreen === screen
        ? state
        : { currentScreen: screen, transitionDir: "forward" },
    );
  },

  resetForTest: () => {
    set({
      currentScreen: "home",
      history: [],
      transitionDir: "forward",
    });
  },
}));
