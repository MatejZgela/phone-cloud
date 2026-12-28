export type RoleLens = "all" | "frontend" | "fullstack" | "product" | "fde" | "ai";

export interface LensProofMetric {
  readonly label: string;
  readonly value: string;
}

export interface RoleLensMeta {
  readonly id: RoleLens;
  readonly label: string;
  readonly shortLabel: string;
  readonly roleTitle: string;
  readonly projectPriority: readonly string[];
  readonly highlightTag: string;
  readonly proofMetrics: readonly [LensProofMetric, LensProofMetric, LensProofMetric];
  readonly featuredProjectId: string;
  readonly featuredCtaLabel: string;
  readonly briefHeading: string;
}

export const ROLE_LENSES: readonly RoleLensMeta[] = [
  {
    id: "all",
    label: "All Systems",
    shortLabel: "All",
    roleTitle: "Senior Frontend & Full-Stack Software Engineer",
    projectPriority: [
      "cognism-architecture",
      "phone-cloud",
      "client-portal-ai",
      "crewsignum",
      "protaxi-pula",
    ],
    highlightTag: "FE · Full-Stack · Product · FDE · AI",
    proofMetrics: [
      { label: "Cognism", value: "4 yrs" },
      { label: "Render", value: "-25%" },
      { label: "PostGIS RLS", value: "<15ms" },
    ],
    featuredProjectId: "cognism-architecture",
    featuredCtaLabel: "Launch Cognism Adapter Lab",
    briefHeading: "Senior Engineering Review",
  },
  {
    id: "frontend",
    label: "Frontend Architecture",
    shortLabel: "FE",
    roleTitle: "Senior Frontend & UI Architecture Engineer",
    projectPriority: [
      "cognism-architecture",
      "phone-cloud",
      "protaxi-pula",
      "mandrac-pos",
      "client-portal-ai",
    ],
    highlightTag: "Angular & React 19 · Signals · 2 UI Migrations",
    proofMetrics: [
      { label: "Migrations", value: "2 UI libs" },
      { label: "Signals", value: "~70%" },
      { label: "Perf", value: "7.65 KB gz" },
    ],
    featuredProjectId: "cognism-architecture",
    featuredCtaLabel: "Launch Cognism Adapter Lab",
    briefHeading: "Frontend Architecture Review",
  },
  {
    id: "fullstack",
    label: "Full-Stack / Systems",
    shortLabel: "Full-Stack",
    roleTitle: "Senior Full-Stack & Systems Software Engineer",
    projectPriority: [
      "phone-cloud",
      "client-portal-ai",
      "mandrac-pos",
      "crewsignum",
      "istria-villa-sentinel",
    ],
    highlightTag: "Node 22 · FastAPI · PostgreSQL/PostGIS · SQLite WAL",
    proofMetrics: [
      { label: "Runtime", value: "Node / FastAPI" },
      { label: "PostGIS RLS", value: "<15ms" },
      { label: "CI Suite", value: "95 tests" },
    ],
    featuredProjectId: "phone-cloud",
    featuredCtaLabel: "Inspect Bare-Metal Phone Cloud",
    briefHeading: "Full-Stack & Systems Review",
  },
  {
    id: "product",
    label: "Product Engineering",
    shortLabel: "Product",
    roleTitle: "Senior Product & Full-Stack Engineer",
    projectPriority: [
      "cognism-architecture",
      "protaxi-pula",
      "client-portal-ai",
      "phone-cloud",
      "crewsignum",
    ],
    highlightTag: "End-to-End UX → API → Postgres → Sentry Replay",
    proofMetrics: [
      { label: "Shipped", value: "10+ features" },
      { label: "UI Bugs", value: "-30% QA" },
      { label: "A11y", value: "0 WCAG AA" },
    ],
    featuredProjectId: "cognism-architecture",
    featuredCtaLabel: "Read Cognism Product Impact",
    briefHeading: "Product Engineering Review",
  },
  {
    id: "fde",
    label: "Forward Deployed / Field",
    shortLabel: "FDE",
    roleTitle: "Forward Deployed & Field Systems Engineer",
    projectPriority: [
      "phone-cloud",
      "crewsignum",
      "mandrac-pos",
      "client-portal-ai",
      "istria-villa-sentinel",
    ],
    highlightTag: "Real-World Deployments · Offline Field · Algebra Lecturer",
    proofMetrics: [
      { label: "Bare-Metal", value: "Android 17" },
      { label: "Field Sync", value: "Offline WAL" },
      { label: "Comms", value: "Algebra Lect." },
    ],
    featuredProjectId: "crewsignum",
    featuredCtaLabel: "Launch Offline Geofence Lab",
    briefHeading: "Forward Deployed Engineering Review",
  },
  {
    id: "ai",
    label: "AI Engineering",
    shortLabel: "AI",
    roleTitle: "Applied AI & Full-Stack Software Engineer",
    projectPriority: [
      "client-portal-ai",
      "phone-cloud",
      "cognism-architecture",
      "crewsignum",
      "istria-villa-sentinel",
    ],
    highlightTag: "Gemini Workflows · Zero-Knowledge Vault · MSc CS",
    proofMetrics: [
      { label: "Pipeline", value: "Gemini AI" },
      { label: "Security", value: "0-Know Vault" },
      { label: "Degree", value: "MSc CS" },
    ],
    featuredProjectId: "client-portal-ai",
    featuredCtaLabel: "Launch WebCrypto Vault Lab",
    briefHeading: "AI & Applied Engineering Review",
  },
];

const LENS_SET = new Set<string>(ROLE_LENSES.map((item) => item.id));

const LEGACY_LENS_ALIASES: Record<string, RoleLens> = {
  angular: "frontend",
  react: "frontend",
  mobile: "fde",
};

export function normalizeRoleLens(raw: string): RoleLens {
  const cleaned = raw.trim().toLowerCase();
  if (LENS_SET.has(cleaned)) return cleaned as RoleLens;
  if (cleaned in LEGACY_LENS_ALIASES) return LEGACY_LENS_ALIASES[cleaned]!;
  return "all";
}

export function parseRoleLensFromSearch(search: string): RoleLens {
  try {
    const params = new URLSearchParams(search);
    const raw = params.get("lens") ?? "";
    return normalizeRoleLens(raw);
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
  if (typeof window === "undefined") return lens === "all" ? "/" : `/brief/${lens}`;
  const params = new URLSearchParams(window.location.search);
  if (lens === "all") {
    params.delete("lens");
  } else {
    params.set("lens", lens);
  }
  const qs = params.toString();
  return `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
}
