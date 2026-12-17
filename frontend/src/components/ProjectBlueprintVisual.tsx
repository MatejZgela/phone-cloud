import type { ProjectCaseStudy } from "../data/projects";

interface BlueprintSpec {
  readonly code: string;
  readonly kpis: readonly { label: string; value: string }[];
  readonly nodes: readonly { step: string; label: string; sub: string }[];
  readonly footerNote: string;
}

const PROJECT_BLUEPRINTS: Record<string, BlueprintSpec> = {
  "phone-cloud": {
    code: "HW-01 // MI9T-PULA",
    kpis: [
      { label: "SSE Cadence", value: "2.5s" },
      { label: "Motor Mutex", value: "60s" },
      { label: "SQLite TTL", value: "90 Days" },
    ],
    nodes: [
      { step: "01", label: "Browser SPA", sub: "React 19 · <200 KB gz" },
      { step: "02", label: "Cloudflare Tunnel", sub: "Zero open router ports" },
      { step: "03", label: "Termux + runit", sub: "Node 22 · 127.0.0.1:3000" },
      { step: "04", label: "Actuator + WAL", sub: "am start · node:sqlite" },
    ],
    footerNote: "Pure-JS ARM64 stack · Zero native C++ addons",
  },
  "client-portal-ai": {
    code: "CRYPTO-02 // ZK-VAULT",
    kpis: [
      { label: "Browser RAM", value: "~30 MB" },
      { label: "Envelope", value: "RSA-4096" },
      { label: "Chunk Size", value: "10 MB" },
    ],
    nodes: [
      { step: "01", label: "File Stream API", sub: "Direct-to-disk · 5 GB+" },
      { step: "02", label: "Web Worker Pool", sub: "PBKDF2 600k · Zero-copy" },
      { step: "03", label: "AES-256-GCM + AAD", sub: "Non-extractable keys" },
      { step: "04", label: "FastAPI Proxy", sub: "Auth0 JWKS -> Drive" },
    ],
    footerNote: "Plaintext never touches FastAPI or Google Drive",
  },
  crewsignum: {
    code: "GEO-03 // FIELD-OPS",
    kpis: [
      { label: "RLS Query", value: "<15 ms" },
      { label: "Grace Window", value: "15 min" },
      { label: "Realtime", value: "<100 ms" },
    ],
    nodes: [
      { step: "01", label: "Background GPS", sub: "25m / 60s battery guard" },
      { step: "02", label: "Ray-Cast PIP", sub: "On-device geofencing" },
      { step: "03", label: "expo-sqlite Queue", sub: "Atomic HTTP 201 purge" },
      { step: "04", label: "PostGIS + RLS", sub: "SECURITY DEFINER cache" },
    ],
    footerNote: "Zero dropped timesheets in offline basements",
  },
  "istria-villa-sentinel": {
    code: "IOT-04 // SPLIT-BRAIN",
    kpis: [
      { label: "Mobile Heap", value: "<18 MB" },
      { label: "Gate Lock", value: "<=35 m" },
      { label: "Jest Suite", value: "18 / 18" },
    ],
    nodes: [
      { step: "01", label: "FaceID Vault", sub: "Local PII + raw GPS" },
      { step: "02", label: "Zod PII Firewall", sub: "Blocks leaks (HTTP 422)" },
      { step: "03", label: "15-Slot Forensic", sub: "SHA-256 + RFC 3161" },
      { step: "04", label: "Shelly + Fiscal", sub: "5m IoT · EPC/HUB3 QR" },
    ],
    footerNote: "Anonymous KEY-014 tokens only in cloud sync",
  },
  "mandrac-pos": {
    code: "POS-05 // PURE-TS",
    kpis: [
      { label: "Runtime Deps", value: "4 Total" },
      { label: "Strict TS", value: "10.6k LOC" },
      { label: "CI Tests", value: "41 / 41" },
    ],
    nodes: [
      { step: "01", label: "node:http Router", sub: "Zero Express overhead" },
      { step: "02", label: "Zod + 3-Role RBAC", sub: "Salted scrypt PIN auth" },
      { step: "03", label: "Scratch ISO QR", sub: "GF(256) + Reed-Solomon" },
      { step: "04", label: "node:sqlite (11)", sub: "FIFO lots · 16 fraud rules" },
    ],
    footerNote: "Integer cents/bps accounting · Zero float drift",
  },
  motolog: {
    code: "MOBILE-06 // SQLITE-GC",
    kpis: [
      { label: "Image Pipeline", value: "-85% Size" },
      { label: "Peak Memory", value: "-90% RAM" },
      { label: "Garage UX", value: "Local-1st" },
    ],
    nodes: [
      { step: "01", label: "JPEG Pipeline", sub: "800px / 70% normalized" },
      { step: "02", label: "expo-sqlite FK", sub: "CASCADE + atomic schema" },
      { step: "03", label: "Orphan Image GC", sub: "Disk/SQLite reconcile" },
      { step: "04", label: "JSZip + SAF PDF", sub: "Binary stream backups" },
    ],
    footerNote: "Eliminated 3-5s AsyncStorage freezes & OOMs",
  },
  "protaxi-pula": {
    code: "WEB-07 // ZERO-REACT",
    kpis: [
      { label: "Initial JS", value: "7.65 KB" },
      { label: "Mobile LCP", value: "972 ms" },
      { label: "WCAG 2.2 AA", value: "0 Errors" },
    ],
    nodes: [
      { step: "01", label: "Astro 5 Static", sub: "0 KB client React" },
      { step: "02", label: "WAAPI Engine", sub: "3.88 KB gz scroll anim" },
      { step: "03", label: "Zod Quote Funnel", sub: "8s timeout + fallback" },
      { step: "04", label: "Strict CSP Parity", sub: "0 inline scripts/styles" },
    ],
    footerNote: "33 Vitest + Playwright/axe-core verified",
  },
  "excel-factorial-row": {
    code: "MATH-08 // BIGINT-WEB",
    kpis: [
      { label: "Exact Range", value: "0!–500!" },
      { label: "Max Precision", value: "1,135 Dig" },
      { label: "Vitest Suite", value: "74 / 74" },
    ],
    nodes: [
      { step: "01", label: "Office.js Host", sub: "Shared Runtime · 1500ms" },
      { step: "02", label: "Worker Cache", sub: "Monotonic BigInt prefix" },
      { step: "03", label: "Exact String Spill", sub: "No 21! float truncation" },
      { step: "04", label: "React Task Pane", sub: "Row/Col fullRebuild" },
    ],
    footerNote: "PNA preflight ready for Excel on the Web",
  },
  marsonia: {
    code: "CMS-09 // ASSET-PIPE",
    kpis: [
      { label: "Total JS", value: "<70 KB" },
      { label: "Vite 8 Build", value: "<2.5 s" },
      { label: "Masonry Grid", value: "40+ Imgs" },
    ],
    nodes: [
      { step: "01", label: "import.meta.glob", sub: "Build-time asset index" },
      { step: "02", label: "Observer Hooks", sub: "Native GPU parallax" },
      { step: "03", label: "A11y Lightbox", sub: "Zero gallery libraries" },
      { step: "04", label: "Serverless Lead", sub: "Schema + race guards" },
    ],
    footerNote: "Zero backend attack surface · Fast 4G LCP",
  },
};

export interface ProjectBlueprintVisualProps {
  readonly project: ProjectCaseStudy;
  readonly compact?: boolean;
}

export function ProjectBlueprintVisual({
  project,
}: ProjectBlueprintVisualProps) {
  const spec = PROJECT_BLUEPRINTS[project.id] ?? PROJECT_BLUEPRINTS["phone-cloud"];
  if (!spec) return null;

  return (
    <div
      data-testid={`project-blueprint-${project.id}`}
      className="relative min-w-0 w-full overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 sm:p-5"
    >
      {/* Blueprint Header */}
      <div className="flex min-w-0 items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3 font-mono text-[10px]">
        <span className="truncate uppercase tracking-[0.14em] text-emerald-500">
          {spec.code}
        </span>
        <span className="shrink-0 text-[var(--text-muted)]">SYSTEM BLUEPRINT</span>
      </div>

      {/* Quantified KPI Row */}
      <dl className="mt-3 grid grid-cols-3 gap-2 font-mono tabular-nums">
        {spec.kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="min-w-0 rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 py-2 sm:px-2.5"
          >
            <dt className="truncate text-[8.5px] uppercase tracking-wider text-[var(--text-muted)] sm:text-[9px]">
              {kpi.label}
            </dt>
            <dd className="mt-0.5 truncate text-[11px] font-semibold text-[var(--text-primary)] sm:text-sm">
              {kpi.value}
            </dd>
          </div>
        ))}
      </dl>

      {/* Hairline Architecture Pipeline Nodes */}
      <ol className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {spec.nodes.map((node, idx) => (
          <li
            key={node.step}
            className="relative min-w-0 rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)]/75 p-2.5"
          >
            <div className="flex items-center justify-between font-mono text-[9px]">
              <span className="font-semibold text-emerald-500">NODE {node.step}</span>
              <span className="text-[var(--text-muted)]">
                {idx < spec.nodes.length - 1 ? "->" : "OUT"}
              </span>
            </div>
            <p className="mt-1 truncate text-xs font-semibold text-[var(--text-primary)]">
              {node.label}
            </p>
            <p className="truncate font-mono text-[10px] text-[var(--text-muted)]">
              {node.sub}
            </p>
          </li>
        ))}
      </ol>

      {/* Verification / Invariant Footer */}
      <div className="mt-4 flex min-w-0 items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5 font-mono text-[10px] text-[var(--text-muted)]">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
          <span className="truncate">{spec.footerNote}</span>
        </span>
        <span className="shrink-0 uppercase text-[var(--text-secondary)]">
          VERIFIED
        </span>
      </div>
    </div>
  );
}
