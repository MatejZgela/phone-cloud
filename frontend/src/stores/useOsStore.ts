import { create } from "zustand";
import { normalizeRoleLens, parseRoleLensFromSearch, type RoleLens } from "../lib/roleLens";

export type OsScreen =
  | "home"
  | "about"
  | "telemetry"
  | "architecture"
  | "actuator"
  | "projects"
  | "experience"
  | "privacy";

export type OsLabId = "webcrypto" | "raycasting" | "cognism-adapter" | "pr-review";

export interface ActiveBriefMeta {
  readonly code: string;
  readonly label: string;
  readonly roleLens: RoleLens;
  readonly highlightProject?: string | null;
  readonly note?: string | null;
}

export interface OsScreenMeta {
  readonly title: string;
  readonly expandable?: boolean;
}

export const OS_SCREEN_META: Record<OsScreen, OsScreenMeta> = {
  home: { title: "MatejOS" },
  about: { title: "About Matej" },
  telemetry: { title: "Telemetry", expandable: true },
  architecture: { title: "Architecture", expandable: true },
  actuator: { title: "Ping My Desk", expandable: true },
  projects: { title: "Case Studies", expandable: true },
  experience: { title: "Experience", expandable: true },
  privacy: { title: "Privacy & GDPR" },
};

const HASH_TO_SCREEN: Record<string, OsScreen> = {
  home: "home",
  about: "about",
  telemetry: "telemetry",
  architecture: "architecture",
  actuator: "actuator",
  ping: "actuator",
  projects: "projects",
  experience: "experience",
  privacy: "privacy",
};

const SAFE_ITEM_ID_RE = /^[a-z0-9_-]{1,64}$/i;

export interface ParsedOsHash {
  screen: OsScreen;
  itemId: string | null;
}

export function parseOsLocationFromHash(hash: string): ParsedOsHash {
  const cleaned = hash.trim().replace(/^#/, "");
  if (!cleaned) return { screen: "home", itemId: null };
  const [rawScreen = "", rawItem = ""] = cleaned.split("/");
  const screen = HASH_TO_SCREEN[rawScreen.toLowerCase()] ?? "home";
  const itemId =
    rawItem && SAFE_ITEM_ID_RE.test(rawItem) ? rawItem.toLowerCase() : null;
  return { screen, itemId };
}

export function parseOsScreenFromHash(hash: string): OsScreen {
  return parseOsLocationFromHash(hash).screen;
}

function readInjectedBriefMeta(): ActiveBriefMeta | null {
  if (typeof document === "undefined") return null;
  const raw = document
    .querySelector('meta[name="phone-cloud-brief"]')
    ?.getAttribute("content");
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (typeof parsed.code !== "string" || typeof parsed.label !== "string") {
      return null;
    }
    return {
      code: parsed.code,
      label: parsed.label,
      roleLens:
        typeof parsed.roleLens === "string"
          ? normalizeRoleLens(parsed.roleLens)
          : "all",
      highlightProject:
        typeof parsed.highlightProject === "string" ? parsed.highlightProject : null,
      note: typeof parsed.note === "string" ? parsed.note : null,
    };
  } catch {
    return null;
  }
}

function parseInitialPathRoute(): {
  screen: OsScreen;
  itemId: string | null;
  lens: RoleLens | null;
} {
  if (typeof window === "undefined") {
    return { screen: "home", itemId: null, lens: null };
  }
  const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
  const briefMatch = pathname.match(/^\/brief\/([a-z0-9_-]+)$/i);
  if (briefMatch?.[1]) {
    return {
      screen: "home",
      itemId: null,
      lens: normalizeRoleLens(briefMatch[1]),
    };
  }
  const projMatch = pathname.match(/^\/p\/([a-z0-9_-]+)$/i);
  if (projMatch?.[1] && SAFE_ITEM_ID_RE.test(projMatch[1])) {
    return {
      screen: "projects",
      itemId: projMatch[1].toLowerCase(),
      lens: null,
    };
  }
  return { screen: "home", itemId: null, lens: null };
}

function isDesktopViewport(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(min-width: 1024px)").matches
  );
}

function buildHash(screen: OsScreen, itemId: string | null): string {
  if (screen === "home") return "";
  if (itemId && SAFE_ITEM_ID_RE.test(itemId)) {
    return `#${screen}/${itemId}`;
  }
  return `#${screen}`;
}

function syncHash(screen: OsScreen, itemId: string | null, push: boolean): void {
  if (typeof window === "undefined") return;
  const targetHash = buildHash(screen, itemId);
  const currentHash = window.location.hash;
  if (currentHash === targetHash) return;
  try {
    const url = `${window.location.pathname}${window.location.search}${targetHash}`;
    if (push) {
      window.history.pushState(null, "", url);
    } else {
      window.history.replaceState(null, "", url);
    }
  } catch {
    // Ignore history restrictions in sandboxed environments
  }
}

interface OsHistoryEntry {
  screen: OsScreen;
  itemId: string | null;
}

interface OsState {
  currentScreen: OsScreen;
  selectedItemId: string | null;
  activeLabId: OsLabId | null;
  history: OsHistoryEntry[];
  transitionDir: "forward" | "back";
  wideReaderOpen: boolean;
  wireXrayOpen: boolean;
  commandPaletteOpen: boolean;
  roleLens: RoleLens;
  activeBrief: ActiveBriefMeta | null;
  openApp: (screen: OsScreen, options?: { itemId?: string | null; openWide?: boolean }) => void;
  setSelectedItemId: (itemId: string | null, pushHash?: boolean) => void;
  openLab: (labId: OsLabId | null, projectId?: string) => void;
  goBack: () => void;
  goHome: () => void;
  setWideReaderOpen: (open: boolean) => void;
  toggleWideReader: () => void;
  setWireXrayOpen: (open: boolean) => void;
  toggleWireXray: () => void;
  setCommandPaletteOpen: (open: boolean) => void;
  toggleCommandPalette: () => void;
  setRoleLens: (lens: RoleLens) => void;
  syncFromHash: () => void;
  resetForTest: () => void;
}

const initialBrief = readInjectedBriefMeta();
const initialPath = parseInitialPathRoute();
const initialParsed =
  typeof window !== "undefined"
    ? parseOsLocationFromHash(window.location.hash)
    : { screen: "home" as OsScreen, itemId: null };

const resolvedInitialScreen =
  initialParsed.screen !== "home" ? initialParsed.screen : initialPath.screen;
const resolvedInitialItem =
  initialParsed.itemId ?? initialPath.itemId ?? initialBrief?.highlightProject ?? null;

const searchLens =
  typeof window !== "undefined"
    ? parseRoleLensFromSearch(window.location.search)
    : "all";
const initialLens: RoleLens =
  searchLens !== "all"
    ? searchLens
    : initialPath.lens ?? initialBrief?.roleLens ?? "all";

export const useOsStore = create<OsState>((set, get) => ({
  currentScreen: resolvedInitialScreen,
  selectedItemId: resolvedInitialItem,
  activeLabId: null,
  history: [],
  transitionDir: "forward",
  wideReaderOpen: false,
  wireXrayOpen: false,
  commandPaletteOpen: false,
  roleLens: initialLens,
  activeBrief: initialBrief,

  openApp: (screen, options) => {
    const { currentScreen, selectedItemId, history } = get();
    const nextItemId = options?.itemId !== undefined ? options.itemId : null;
    if (screen === "home") {
      syncHash("home", null, true);
      set({
        currentScreen: "home",
        selectedItemId: null,
        activeLabId: null,
        history: [],
        transitionDir: "back",
        wideReaderOpen: false,
      });
      return;
    }

    const autoWide =
      options?.openWide !== undefined
        ? options.openWide
        : OS_SCREEN_META[screen].expandable && isDesktopViewport()
          ? true
          : OS_SCREEN_META[screen].expandable
            ? get().wideReaderOpen
            : false;

    if (screen === currentScreen && nextItemId === selectedItemId) {
      if (autoWide && !get().wideReaderOpen) {
        set({ wideReaderOpen: true });
      }
      return;
    }

    syncHash(screen, nextItemId, true);
    set({
      currentScreen: screen,
      selectedItemId: nextItemId,
      activeLabId: null,
      history:
        screen !== currentScreen
          ? [...history, { screen: currentScreen, itemId: selectedItemId }].slice(-10)
          : history,
      transitionDir: "forward",
      wideReaderOpen: autoWide,
    });
  },

  setSelectedItemId: (itemId, pushHash = false) => {
    const { currentScreen } = get();
    if (currentScreen !== "home") {
      syncHash(currentScreen, itemId, pushHash);
    }
    set({ selectedItemId: itemId });
  },

  openLab: (labId, projectId) => {
    if (labId === null) {
      set({ activeLabId: null });
      return;
    }
    const isDesktop = isDesktopViewport();
    if (labId === "pr-review") {
      syncHash("experience", "cognism", false);
      set({
        currentScreen: "experience",
        selectedItemId: "cognism",
        activeLabId: "pr-review",
        wideReaderOpen: isDesktop ? true : get().wideReaderOpen,
      });
      return;
    }
    const targetProject =
      projectId ??
      (labId === "webcrypto"
        ? "client-portal-ai"
        : labId === "cognism-adapter"
          ? "cognism-architecture"
          : "crewsignum");
    syncHash("projects", targetProject, false);
    set({
      currentScreen: "projects",
      selectedItemId: targetProject,
      activeLabId: labId,
      wideReaderOpen: isDesktop ? true : get().wideReaderOpen,
    });
  },

  goBack: () => {
    const { history } = get();
    if (history.length === 0) {
      syncHash("home", null, true);
      set({
        currentScreen: "home",
        selectedItemId: null,
        activeLabId: null,
        history: [],
        transitionDir: "back",
        wideReaderOpen: false,
      });
      return;
    }
    const nextHistory = [...history];
    const previous = nextHistory.pop() ?? { screen: "home" as OsScreen, itemId: null };
    syncHash(previous.screen, previous.itemId, true);
    set({
      currentScreen: previous.screen,
      selectedItemId: previous.itemId,
      activeLabId: null,
      history: nextHistory,
      transitionDir: "back",
      wideReaderOpen:
        previous.screen === "home" || !OS_SCREEN_META[previous.screen].expandable
          ? false
          : get().wideReaderOpen,
    });
  },

  goHome: () => {
    if (get().currentScreen === "home") return;
    syncHash("home", null, true);
    set({
      currentScreen: "home",
      selectedItemId: null,
      activeLabId: null,
      history: [],
      transitionDir: "back",
      wideReaderOpen: false,
    });
  },

  setWideReaderOpen: (wideReaderOpen) => set({ wideReaderOpen }),
  toggleWideReader: () => set((s) => ({ wideReaderOpen: !s.wideReaderOpen })),

  setWireXrayOpen: (wireXrayOpen) => set({ wireXrayOpen }),
  toggleWireXray: () => set((s) => ({ wireXrayOpen: !s.wireXrayOpen })),

  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
  toggleCommandPalette: () => set((s) => ({ commandPaletteOpen: !s.commandPaletteOpen })),

  setRoleLens: (roleLens) => {
    if (typeof window !== "undefined") {
      try {
        const params = new URLSearchParams(window.location.search);
        if (roleLens === "all") {
          params.delete("lens");
        } else {
          params.set("lens", roleLens);
        }
        const qs = params.toString();
        const url = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
        window.history.replaceState(null, "", url);
      } catch {
        // Ignore history restrictions
      }
    }
    set({ roleLens });
  },

  syncFromHash: () => {
    if (typeof window === "undefined") return;
    const { screen, itemId } = parseOsLocationFromHash(window.location.hash);
    const lens = parseRoleLensFromSearch(window.location.search);
    set((state) => {
      if (
        state.currentScreen === screen &&
        state.selectedItemId === itemId &&
        state.roleLens === lens
      ) {
        return state;
      }
      return {
        currentScreen: screen,
        selectedItemId: itemId,
        activeLabId: null,
        roleLens: lens,
        transitionDir: screen === "home" ? "back" : "forward",
        wideReaderOpen:
          screen === "home" || !OS_SCREEN_META[screen].expandable
            ? false
            : state.wideReaderOpen,
      };
    });
  },

  resetForTest: () => {
    const parsed =
      typeof window !== "undefined"
        ? parseOsLocationFromHash(window.location.hash)
        : { screen: "home" as OsScreen, itemId: null };
    const lens =
      typeof window !== "undefined"
        ? parseRoleLensFromSearch(window.location.search)
        : "all";
    set({
      currentScreen: parsed.screen,
      selectedItemId: parsed.itemId,
      activeLabId: null,
      history: [],
      transitionDir: "forward",
      wideReaderOpen: false,
      wireXrayOpen: false,
      commandPaletteOpen: false,
      roleLens: lens,
      activeBrief: null,
    });
  },
}));
