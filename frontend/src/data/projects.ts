import { PHONE_CLOUD_REPO_URL } from "./profile";

export interface ProjectDiagramNode {
  readonly label: string;
  readonly sublabel: string;
  readonly tone?: "emerald" | "amber" | "neutral";
}

export interface ProjectDiagramSpec {
  readonly title: string;
  readonly boundaryLabel: string;
  readonly nodes: readonly ProjectDiagramNode[];
}

export interface ProjectCaseStudy {
  readonly id: string;
  readonly name: string;
  readonly year: string;
  readonly roleScope?: string;
  readonly category: string;
  readonly tagline: string;
  readonly stack: readonly string[];
  readonly problem: string;
  readonly architecture: string;
  readonly tradeoffs: readonly string[];
  readonly diagram?: ProjectDiagramSpec;
  readonly featured?: boolean;
  readonly isThisServer?: boolean;
  readonly repoUrl?: string;
  readonly liveUrl?: string;
  readonly accessNote?: string;
}

export const PROJECTS: readonly ProjectCaseStudy[] = [
  // Flagship Case Studies (4: 2 public/live + 2 private/commercial)
  {
    id: "phone-cloud",
    name: "Bare-Metal Phone Cloud",
    year: "2026",
    roleScope: "Personal · Bare-Metal",
    category: "Live Hardware, Observability & Telemetry Platform",
    tagline:
      "Live portfolio hosted on a 2019 Xiaomi Mi 9T on my desk — letting recruiters inspect real-time hardware metrics and trigger physical feedback safely.",
    stack: [
      "React 19",
      "TypeScript",
      "Zustand",
      "Node 22",
      "Express",
      "node:sqlite",
      "Sentry",
      "Cloudflare Tunnel",
    ],
    featured: true,
    isThisServer: true,
    repoUrl: PHONE_CLOUD_REPO_URL,
    problem:
      "Static developer portfolios rarely demonstrate real production operations. I wanted visitors and recruiters to inspect live phone telemetry and trigger physical hardware feedback safely in seconds.",
    architecture:
      "Cloudflare Zero Trust routes HTTPS to loopback Express on Termux/Node 22 supervised by runit, streaming battery/RAM telemetry over SSE every 2.5s while guarding am-start camera actuation, privacy-minimized SQLite analytics, and dual Telegram bots.",
    tradeoffs: [
      "Replaced termux-camera-photo (broken 0-byte output on Android 17) with an argument-safe execFile('am', ...) front-camera intent + 3.5s HOME return.",
      "Protected the stepper motor with a 60s global cooldown mutex plus a 2 req / 15 min per-IP rate limit keyed on CF-Connecting-IP.",
      "Kept root backend dependencies strictly pure-JS for Termux ARM64 deploys and enforced a < 200 KB gzipped initial JS gate for home upload bandwidth.",
    ],
  },
  {
    id: "client-portal-ai",
    name: "Client Portal AI",
    year: "2026",
    roleScope: "Commercial · Solo",
    category: "AI-Assisted Onboarding & Client-Side Encrypted Document SaaS",
    tagline:
      "AI-assisted client onboarding and document collection for regulated teams — pairing dynamic Gemini prompt workflows for checklist matching with client-side browser envelope encryption (server stores ciphertext only, ~30 MB flat RAM).",
    stack: [
      "Angular 22",
      "TypeScript",
      "RxJS",
      "WebCrypto",
      "Web Workers",
      "Python / FastAPI",
      "PostgreSQL",
      "Google Drive API",
      "Gemini API",
    ],
    featured: true,
    accessNote:
      "Private / commercial system — sanitized architecture & code walkthrough available during interviews.",
    diagram: {
      title: "AI Onboarding & Client-Side Encryption Pipeline",
      boundaryLabel: "Trust Boundary · Plaintext Stays Client-Side",
      nodes: [
        {
          label: "Browser Web Worker",
          sublabel:
            "RSA-4096 + 10 MB AES-256-GCM (~30 MB flat RAM, magic-byte & truncation checks)",
          tone: "emerald",
        },
        {
          label: "Trust Boundary: Ciphertext vs. Metadata",
          sublabel:
            "Plaintext files stay client-side; only sanitized metadata hits AI workflows",
          tone: "amber",
        },
        {
          label: "FastAPI Proxy + Gemini Prompt Engine",
          sublabel:
            "Auth0 RS256 JWKS · dynamic prompts & checklist matching · 5-strike OTP lockout",
          tone: "neutral",
        },
        {
          label: "Google Drive + PostgreSQL",
          sublabel: "Resumable encrypted blob storage · active drift reconciliation",
          tone: "neutral",
        },
      ],
    },
    problem:
      "Regulated advisory teams needed sensitive multi-gigabyte client PDFs stored in cloud drives without exposing plaintext to central servers or crashing browser tabs from RAM bloat.",
    architecture:
      "Pairs dynamic Gemini prompt workflows (structured per-portal onboarding checklists and requirement matching) with 10 MB chunked AES-256-GCM + RSA-OAEP 4096 envelope cryptography in Web Workers (Transferable ArrayBuffers, File System Access API disk streaming, magic-byte & chunk-count verification) proxied via FastAPI + HTTPX to Google Drive resumable uploads with Auth0 RS256 JWKS.",
    tradeoffs: [
      "Derived master keys with 600k-iteration PBKDF2 and unwrapped RSA private keys as non-extractable (extractable: false) to neutralize XSS key exfiltration.",
      "Bound chunk order via GCM AAD, verified chunk counts against truncation, and validated binary magic bytes client-side while keeping browser RAM flat at ~30 MB on 5 GB+ files.",
      "Kept dynamic Gemini prompt workflows on structured onboarding metadata while shelving unbounded chunked-document LLM analysis over token-abuse risk—authoring a Two-Tier ADR separating the Client-Encrypted Vault from Connected Cloud/AI tiers.",
    ],
  },
  {
    id: "crewsignum",
    name: "CrewSignum",
    year: "2026",
    roleScope: "Commercial · Solo",
    category: "Offline-First Field Workforce & Geospatial Platform",
    tagline:
      "Field and construction crews clock in reliably without cell signal, syncing shifts automatically while cutting database RLS latency from >800ms to <15ms.",
    stack: [
      "React Native 0.81",
      "Expo SDK 54",
      "TypeScript",
      "Angular",
      "Zustand",
      "expo-sqlite",
      "PostgreSQL / PostGIS",
      "Sentry",
    ],
    featured: true,
    accessNote:
      "Private / commercial system — sanitized architecture & code walkthrough available during interviews.",
    diagram: {
      title: "Offline-First Sync Topology",
      boundaryLabel: "Offline-First Queue · Multi-Tenant RLS",
      nodes: [
        {
          label: "RN Mobile + expo-sqlite WAL Queue",
          sublabel: "Zero dropped shifts in basements & low-signal job sites",
          tone: "emerald",
        },
        {
          label: "On-Device Ray-Casting Geofence",
          sublabel: "Pure-math PIP containment · 25m / 60s battery-safe polling",
          tone: "neutral",
        },
        {
          label: "Atomic Batch Sync",
          sublabel: "Rows purged only after confirmed HTTP 201 · 30s watchdog",
          tone: "amber",
        },
        {
          label: "PostGIS + SECURITY DEFINER RLS",
          sublabel: "<15ms tenant queries · <100ms live crew dashboard updates",
          tone: "neutral",
        },
      ],
    },
    problem:
      "Construction and field crews regularly lose cellular signal in basements and rural sites, dropping naive HTTP timesheets while continuous GPS polling drains worker batteries.",
    architecture:
      "Paired a synchronous expo-sqlite write-ahead queue and atomic batch syncer with background location services (25m / 60s), on-device Ray-Casting Point-in-Polygon geofencing, a 15-minute grace state machine, 30s health watchdog, and <100ms Supabase Realtime crew updates.",
    tradeoffs: [
      "Computed real-time containment locally with pure-math Ray-Casting PIP instead of burning battery and round-trips on constant PostGIS network calls.",
      "Fixed PostgreSQL Row-Level Security policy recursion using cached SECURITY DEFINER context, cutting query latency from >800ms down to <15ms.",
      "Purged local queue rows atomically only after HTTP 201 confirmation and integrated Sentry to diagnose Android Fabric auth-navigation races.",
    ],
  },
  {
    id: "protaxi-pula",
    name: "ProTaxi Pula",
    year: "2026",
    roleScope: "Client · Commercial",
    category: "Zero-React Static Editorial & Quote Funnel",
    tagline:
      "Fast mobile booking site for a local transport business — loads in <1s LCP with 7.65 KB gz JS and 0 automated WCAG 2.2 AA violations (axe-core/Playwright).",
    stack: [
      "Astro 5",
      "TypeScript",
      "Tailwind CSS v4",
      "WAAPI",
      "Zod",
      "Vitest",
      "Playwright",
    ],
    featured: true,
    liveUrl: "https://taxi-pula.eu",
    problem:
      "Local transport sites frequently ship multi-hundred-kilobyte SPA bundles that stall on 4G mobile networks and break strict Content Security Policies or screen-reader navigation.",
    architecture:
      "Pure-static Astro 5 build shipping 7.65 KB gz initial JS with a 3.88 KB gz Web Animations API scrollytelling engine, lazy-loaded Zod quote funnel (8s timeouts, bot checks, mailto/tel fallback), and 8-header security parity across Apache, Cloudflare/Netlify, and Nginx.",
    tradeoffs: [
      "Kept inline scripts and inline styles at zero to satisfy strict script-src 'self'; style-src 'self' CSP headers without nonces.",
      "Verified 0 automated WCAG 2.2 AA violations (axe-core/Playwright) across 6 routes and native <dialog> / inert states alongside 33 Vitest unit tests.",
    ],
  },

  // Additional Selected Projects (5)
  {
    id: "istria-villa-sentinel",
    name: "Istria Villa Sentinel",
    year: "2026",
    roleScope: "Commercial · Solo",
    category: "Local-First PII-Isolated Stewardship, IoT & Fiscal Platform",
    tagline:
      "Protects luxury vacation homes with tamper-evident insurance inspections and IoT alerts — keeping owner addresses and gate codes strictly off the cloud.",
    stack: [
      "React Native (Fabric)",
      "Expo SDK 58",
      "React 19",
      "TypeScript",
      "Node.js",
      "expo-sqlite",
      "TanStack Query",
      "Zod",
      "Jest",
    ],
    featured: false,
    accessNote:
      "Private / commercial system — sanitized architecture & code walkthrough available during interviews.",
    diagram: {
      title: "Split-Brain PII-Isolated Architecture",
      boundaryLabel: "Outbound PII Guard · Local Vault Only",
      nodes: [
        {
          label: "FaceID Local SQLite PII Vault",
          sublabel: "Owner names, addresses, raw GPS & gate codes stay on-device",
          tone: "emerald",
        },
        {
          label: "Zod Outbound Firewall",
          sublabel: "Throws HTTP 422 on any forbidden PII or coordinate pattern",
          tone: "amber",
        },
        {
          label: "Cloud API (Anonymous KEY Tokens)",
          sublabel: "KEY-014 refs · SHA-256 live photos · RFC 3161 timestamps",
          tone: "neutral",
        },
        {
          label: "Shelly IoT + EPC / HUB3 Invoices",
          sublabel: "5-min breaker heartbeats · local Croatian fiscal barcodes",
          tone: "neutral",
        },
      ],
    },
    problem:
      "Unoccupied €1M–€3M villas risk six-figure water/storm insurance denials without verifiable 7–14 day inspections, while storing owner addresses and gate codes in the cloud creates a burglary breach target.",
    architecture:
      "Split-brain topology isolates owner PII and raw GPS inside a FaceID-gated local expo-sqlite vault behind a recursive Zod outbound PII guard, sending only anonymous KEY-014 tokens, <1ms Haversine gate locks (<=35m), SHA-256 watermarked live photos, RFC 3161 timestamps, and Shelly 5-min breaker heartbeats to the cloud.",
    tradeoffs: [
      "Enforced a runtime Zod outbound PII/coordinate guard that throws HTTP 422 before matching forbidden fields or Istria coordinate patterns leave the device.",
      "Eliminated base64 multi-photo bloat across 15 mandatory slots using scoped disk URIs, cutting mobile heap usage from >120 MB to <18 MB.",
      "Generated European EPC SEPA QR and Croatian HUB3 PDF417 barcodes locally (<15ms) alongside Art. 90 ZPDV €60k VAT ceiling tracking (18/18 Jest tests).",
    ],
  },
  {
    id: "mandrac-pos",
    name: "Mandrač Loyalty & POS Companion",
    year: "2026",
    roleScope: "Commercial · Solo",
    category: "Hospitality POS & Pure-TypeScript Crypto Engine",
    tagline:
      "Multi-location hospitality loyalty app preventing staff fraud and rounding drift — built in strict TypeScript with just 4 runtime dependencies.",
    stack: [
      "React 19",
      "TypeScript",
      "Node.js v22",
      "node:sqlite",
      "Tailwind CSS v4",
      "Zod",
      "Vitest",
    ],
    featured: false,
    accessNote:
      "Private / commercial system — sanitized architecture & code walkthrough available during interviews.",
    diagram: {
      title: "Pure-TS Loyalty & Anti-Fraud Stack",
      boundaryLabel: "Pure-TS Core · 4 Runtime Deps",
      nodes: [
        {
          label: "React 19 POS UI (3-Role RBAC)",
          sublabel: "Snapshot-isolated views for cashier, manager & owner roles",
          tone: "emerald",
        },
        {
          label: "Node 22 Pure-TS Core",
          sublabel: "Zod validation · salted scrypt PIN auth · HMAC-SHA256 QR",
          tone: "neutral",
        },
        {
          label: "Anti-Fraud Engine (16 Rules)",
          sublabel: "Integer-cents FIFO point lots · COGS vs. breakage guards",
          tone: "amber",
        },
        {
          label: "node:sqlite (11 Tables, WAL)",
          sublabel: "Zero external DB server · 41/41 Vitest CI checks",
          tone: "neutral",
        },
      ],
    },
    problem:
      "Hospitality venues needed multi-location loyalty and staff anti-fraud enforcement without heavy framework overhead, floating-point rounding drift, or third-party QR dependencies.",
    architecture:
      "Custom node:http router over 11 relational node:sqlite tables and a shared pure domain core enforcing end-to-end Zod boundary validation, 3-role RBAC with snapshot isolation, salted scrypt PIN auth, one-time HMAC-SHA256 QR tokens, and 16 typed anti-fraud rules.",
    tradeoffs: [
      "Implemented ISO/IEC 18004 QR encoding (GF(256) + Reed-Solomon ECC) directly in pure TypeScript to keep total runtime dependencies down to 4.",
      "Modeled all hospitality economics (FIFO expiring point lots, Spend-to-Stamps scaling, COGS vs. breakage) in integer cents/bps to prevent float drift.",
      "Verified state isolation, rate limiting, and fraud rules with 41/41 Vitest and React Testing Library tests in CI.",
    ],
  },
  {
    id: "motolog",
    name: "MotoLog",
    year: "2026",
    roleScope: "Open-Source · Solo",
    category: "Offline-First Cross-Platform Maintenance Tracker",
    tagline:
      "Open-source garage app for tracking vehicle maintenance offline — eliminated UI freezes and cut photo/backup memory footprint by >85–90%.",
    stack: [
      "React Native 0.83",
      "Expo SDK 55",
      "TypeScript",
      "expo-sqlite",
      "JSZip",
      "Sentry",
    ],
    featured: false,
    repoUrl: "https://github.com/MatejZgela/MotoLog",
    problem:
      "Serialized AsyncStorage collections froze UI threads for 3–5s on mid-tier Android phones, while uncompressed receipt photos and Base64 JSON backups triggered OOM crashes.",
    architecture:
      "Migrated to synchronous indexed expo-sqlite with foreign-key CASCADE deletes and atomic schema migrations, paired with an 800px/70% JPEG image pipeline, disk orphan garbage collection, binary JSZip backups, dual time/distance reminders, and Android SAF PDF export.",
    tradeoffs: [
      "Replaced Base64 JSON export bundles with binary JSZip archives backed by isolated file URIs, cutting peak memory usage by >90%.",
      "Scheduled a background orphan-image GC pass reconciling filesystem files against active SQLite log records so deleted logs never leak disk space.",
      "Removed cloud backend coupling in favor of local-first SQLite + Sentry crash/performance tracing for zero-latency garage use.",
    ],
  },
  {
    id: "marsonia",
    name: "Marsonia d.o.o.",
    year: "2026",
    roleScope: "Client · Commercial",
    category: "Commercial Web Architecture & Asset Pipeline",
    tagline:
      "Commercial construction showcase shipping <70 KB gz JS with automated 40+ image galleries and a reliable serverless quote form.",
    stack: [
      "React 19",
      "Vite 8",
      "Tailwind CSS",
      "IntersectionObserver",
      "Web3Forms",
    ],
    featured: false,
    liveUrl: "https://marsonia.hr/",
    problem:
      "Construction showcase sites often bundle heavy animation/gallery libraries and manually wire dozens of portfolio imports, degrading mobile LCP and maintainability.",
    architecture:
      "Used Vite build-time import.meta.glob to ingest 40+ project images into a CSS masonry grid with derived alt metadata, custom IntersectionObserver scroll hooks, GPU parallax, and a race-condition-guarded serverless lead form.",
    tradeoffs: [
      "Replaced heavy scroll/lightbox dependencies with native IntersectionObserver hooks and keyboard-accessible modal isolation (<70 KB gz total JS).",
      "Eliminated dedicated backend attack surface using serverless form submission (Web3Forms) with consent gating and explicit loading/error state guards.",
    ],
  },
  {
    id: "excel-factorial-row",
    name: "Excel Factorial Row",
    year: "2026",
    roleScope: "Open-Source · Solo",
    category: "Office.js Shared Runtime & Web Worker Engine",
    tagline:
      "Open-source Excel add-in overcoming Excel's 170! overflow limit to spill exact factorials up to 500! (1,135 digits) without blocking the UI.",
    stack: [
      "TypeScript",
      "React 19",
      "Office.js",
      "Web Workers (BigInt)",
      "Zustand",
      "Vitest",
    ],
    featured: false,
    repoUrl: "https://github.com/MatejZgela/excel-factorial-addin",
    problem:
      "Excel's built-in FACT(N) overflows to #NUM! above 170!, truncates precision past 15 digits at 21!, and cannot dynamically spill a full sequence or toggle Row/Column orientation.",
    architecture:
      "Isolated a pure domain engine (0!–500!) behind a single-owner Dedicated Web Worker monotonic BigInt prefix cache and a React 19 + zustand/vanilla Task Pane calling Excel.CalculationType.fullRebuild.",
    tradeoffs: [
      "Switched output types from IEEE-754 number to exact decimal string at 18! (safely below Number.MAX_SAFE_INTEGER and 21! truncation) so all 1,135 digits of 500! stay intact.",
      "Bounded Shared Runtime hydration with a 1500ms timeout and handled Chromium Private Network Access (PNA) preflights for Excel on the Web (74/74 Vitest tests).",
    ],
  },
];
