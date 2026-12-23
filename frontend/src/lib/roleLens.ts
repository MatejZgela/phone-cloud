export type RoleLens = "all" | "angular" | "react" | "fullstack" | "mobile";

export interface RoleLensMeta {
  readonly id: RoleLens;
  readonly label: string;
  readonly shortLabel: string;
  readonly projectPriority: readonly string[];
  readonly highlightTag: string;
}

export const ROLE_LENSES: readonly RoleLensMeta[] = [
  {
    id: "all",
    label: "All Systems",
    shortLabel: "All",
    projectPriority: [
      "cognism-architecture",
      "phone-cloud",
      "client-portal-ai",
      "crewsignum",
      "protaxi-pula",
    ],
    highlightTag: "Full-Stack · Frontend Architecture · Systems",
  },
  {
    id: "angular",
    label: "Angular / Frontend Arch",
    shortLabel: "Angular",
    projectPriority: [
      "cognism-architecture",
      "client-portal-ai",
      "crewsignum",
      "phone-cloud",
      "protaxi-pula",
    ],
    highlightTag: "4 yrs Cognism · Micro-Frontends · Signals & UI Migrations",
  },
  {
    id: "react",
    label: "React / Web Perf",
    shortLabel: "React",
    projectPriority: [
      "phone-cloud",
      "mandrac-pos",
      "protaxi-pula",
      "excel-factorial-row",
      "marsonia",
    ],
    highlightTag: "React 19 · Strict TS · <200 KB gz · WCAG 2.2",
  },
  {
    id: "fullstack",
    label: "Full-Stack / Systems",
    shortLabel: "Full-Stack",
    projectPriority: [
      "phone-cloud",
      "client-portal-ai",
      "mandrac-pos",
      "crewsignum",
      "istria-villa-sentinel",
    ],
    highlightTag: "Node 22 · FastAPI · PostgreSQL/PostGIS · SQLite WAL",
  },
  {
    id: "mobile",
    label: "Mobile / Offline-First",
    shortLabel: "Mobile",
    projectPriority: [
      "crewsignum",
      "istria-villa-sentinel",
      "motolog",
      "phone-cloud",
      "client-portal-ai",
    ],
    highlightTag: "React Native · Expo · expo-sqlite · Geofencing",
  },
];

const LENS_SET = new Set<string>(ROLE_LENSES.map((item) => item.id));

export function parseRoleLensFromSearch(search: string): RoleLens {
  try {
    const params = new URLSearchParams(search);
    const raw = (params.get("lens") ?? "").trim().toLowerCase();
    return LENS_SET.has(raw) ? (raw as RoleLens) : "all";
  } catch {
    return "all";
  }
}

export function getRoleLensMeta(lens: RoleLens): RoleLensMeta {
  return ROLE_LENSES.find((item) => item.id === lens) ?? ROLE_LENSES[0]!;
}

export function sortProjectsForLens<T extends { readonly id: string }>(
  projects: readonly T[],
  lens: RoleLens,
): T[] {
  const priority = getRoleLensMeta(lens).projectPriority;
  const order = new Map(priority.map((id, idx) => [id, idx]));
  return [...projects].sort((a, b) => {
    const ai = order.has(a.id) ? order.get(a.id)! : 999;
    const bi = order.has(b.id) ? order.get(b.id)! : 999;
    return ai - bi;
  });
}

export function buildLensUrl(lens: RoleLens): string {
  if (typeof window === "undefined") return lens === "all" ? "/" : `/?lens=${lens}`;
  const params = new URLSearchParams(window.location.search);
  if (lens === "all") {
    params.delete("lens");
  } else {
    params.set("lens", lens);
  }
  const qs = params.toString();
  return `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
}
