import { getRoleLensMeta, type RoleLens } from "../lib/roleLens";

export const SITE_URL = "https://matejzgela.from.hr";
export const MAILTO_INTRO_URL =
  "mailto:mat.zgela@gmail.com?subject=15-Min%20Engineering%20Intro";

function getSafeEnvHttpsUrl(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" ? parsed.toString() : "";
  } catch {
    return "";
  }
}

export const BOOKING_URL = getSafeEnvHttpsUrl(import.meta.env.VITE_BOOKING_URL);
export const DEMO_VIDEO_URL = getSafeEnvHttpsUrl(import.meta.env.VITE_DEMO_VIDEO_URL);

export interface HiringSpec {
  readonly label: string;
  readonly value: string;
}

export const HIRING_SPECS: readonly HiringSpec[] = [
  { label: "Target", value: "Senior FE · Full-Stack · Product · FDE · AI" },
  { label: "Contract", value: "EU Citizen · Direct / EoR / B2B" },
  { label: "Overlap", value: "CET · 4h+ US East · EU / UK" },
  { label: "Core Stack", value: "TS · Angular · React · Node · AI" },
];

export function buildSlackBrief(
  lens: RoleLens = "all",
  mode: "slack" | "ats" = "slack",
  bookingUrl: string = BOOKING_URL,
): string {
  const meta = getRoleLensMeta(lens);
  const deepLink = lens === "all" ? SITE_URL : `${SITE_URL}/brief/${lens}`;
  const metricLine = meta.proofMetrics.map((m) => `${m.value} ${m.label}`).join(" · ");
  const contactLine = bookingUrl
    ? `Book 15-min intro: ${bookingUrl}`
    : "Email: mat.zgela@gmail.com";

  if (mode === "ats") {
    return [
      `Matej Žgela — ${meta.label} (${metricLine})`,
      "Location: Pula, Croatia (CET · 4h+ US East · EU/UK Remote · Direct/EoR/B2B)",
      "Highlights: 4 yrs Cognism (10+ MFE features, 2 UI migrations, ~70% Signals, 150+ PRs/yr), In2 QA/CI-CD, Algebra Lecturer, MSc CS.",
      `CV: ${SITE_URL}/MatejZgela_CV.pdf | Brief: ${deepLink} | ${contactLine}`,
    ].join("\n");
  }

  return [
    `Matej Žgela — ${meta.briefHeading} (Pula, Croatia · CET)`,
    `• Focus: ${meta.highlightTag} (${metricLine})`,
    "• 4 yrs Cognism: micro-frontend arch, 2 UI migrations (ng-zorro → Kendo → PrimeNG), ~70% Standalone + Signals, -25% render overhead, 150+ PR reviews/yr.",
    "• Broad delivery: TypeScript, Angular, React 19, Node.js 22, Python/FastAPI, PostgreSQL/PostGIS, SQLite WAL, Gemini AI workflows, React Native.",
    `• Tailored live portfolio (runs on a 2019 Xiaomi Mi 9T): ${deepLink} (CV: ${SITE_URL}/MatejZgela_CV.pdf)`,
    `• ${contactLine}`,
  ].join("\n");
}

export const PHONE_CLOUD_REPO_URL = "https://github.com/MatejZgela/phone-cloud";
export const PHONE_CLOUD_ACTUATOR_URL =
  "https://github.com/MatejZgela/phone-cloud/blob/master/server.js";
export const PHONE_CLOUD_INSTRUMENT_URL =
  "https://github.com/MatejZgela/phone-cloud/blob/master/instrument.js";

export interface FocusGroup {
  readonly label: string;
  readonly items: readonly string[];
}

export interface AboutProfileData {
  readonly introParagraphs: readonly string[];
  readonly languages: string;
  readonly focusGroups: readonly FocusGroup[];
}

export interface ProfileLink {
  readonly id: "github" | "linkedin" | "email";
  readonly label: string;
  readonly href: string;
  readonly displayValue: string;
  readonly external: boolean;
}

export interface ProfileHighlight {
  readonly label: string;
  readonly value: string;
}

export interface ProfileData {
  readonly name: string;
  readonly role: string;
  readonly primaryStack: string;
  readonly location: string;
  readonly availabilityLabel: string;
  readonly summary: string;
  readonly secondarySummary: string;
  readonly cvPath: string;
  readonly cvDownloadName: string;
  readonly links: readonly ProfileLink[];
  readonly highlights: readonly ProfileHighlight[];
}

export interface ExperienceMetric {
  readonly label: string;
  readonly value: string;
}

export interface ExperienceItem {
  readonly id: string;
  readonly role: string;
  readonly organization: string;
  readonly period: string;
  readonly location: string;
  readonly summary: string;
  readonly metrics: readonly ExperienceMetric[];
  readonly outcomes: readonly string[];
}

export interface ArchitectureNode {
  readonly id: string;
  readonly step: string;
  readonly title: string;
  readonly subtitle: string;
  readonly detail: string;
  readonly sourceFile: string;
  readonly sourceUrl: string;
}

export interface ArchitectureTradeoff {
  readonly id: string;
  readonly title: string;
  readonly shortLabel: string;
  readonly relatedNodeId: string;
  readonly constraint: string;
  readonly decision: string;
}

export interface HardwareHardeningItem {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly tone: "emerald" | "amber" | "neutral";
}

export const PROFILE: ProfileData = {
  name: "Matej Žgela",
  role: "Senior Frontend & Full-Stack Software Engineer",
  primaryStack: "TypeScript · Angular · React · Node.js · React Native",
  location: "Pula, Croatia",
  availabilityLabel:
    "Pula, HR (CET) · EU, UK, US & Global Remote · Croatia Hybrid/Remote · Direct / EoR / B2B",
  summary:
    "Software engineer combining 4 years of enterprise micro-frontend architecture, UI library migrations, and mentoring at Cognism with offline-first mobile systems, applied cryptography, and full-stack product delivery.",
  secondarySummary:
    "A self-hosted virtual hardware portfolio running directly on an unrooted 2019 Xiaomi Mi 9T (Snapdragon 730, Android 17 custom Pixel ROM).",
  cvPath: "/MatejZgela_CV.pdf",
  cvDownloadName: "MatejZgela_CV.pdf",
  links: [
    {
      id: "github",
      label: "GitHub",
      href: "https://github.com/MatejZgela",
      displayValue: "github.com/MatejZgela",
      external: true,
    },
    {
      id: "linkedin",
      label: "LinkedIn",
      href: "https://www.linkedin.com/in/matej-zgela/",
      displayValue: "linkedin.com/in/matej-zgela",
      external: true,
    },
    {
      id: "email",
      label: "Email",
      href: "mailto:mat.zgela@gmail.com",
      displayValue: "mat.zgela@gmail.com",
      external: false,
    },
  ],
  highlights: [
    { label: "Cognism (Apr 2022–May 2026)", value: "Micro-Frontends & UI Systems" },
    { label: "In2 Group (2021–2022)", value: "QA Automation & CI/CD" },
    { label: "Education & Teaching", value: "MSc CS · Algebra Lecturer" },
    { label: "Production Host", value: "Xiaomi Mi 9T · Node 22" },
  ],
};

export const ABOUT_PROFILE: AboutProfileData = {
  introParagraphs: [
    "Frontend and full-stack engineer with 4 years at Cognism (Apr 2022 – May 2026) designing enterprise micro-frontends, leading two UI library migrations (ng-zorro to Kendo UI, then PrimeNG), modernizing ~70% of legacy NgModules to standalone components with Angular Signals, and mentoring 4–5 engineers across 150+ PRs/year.",
    "Across independent and commercial systems built in 2026 alongside enterprise SaaS work, I build offline-first React Native / expo-sqlite mobile apps, client-side encrypted WebCrypto document pipelines, and bare-metal Node.js systems—backed by an MSc in Computer Science (Juraj Dobrila University, Pula), QA/CI-CD roots at In2 Group, and guest lecturing in Frontend Development at Algebra University.",
  ],
  languages: "Croatian (Native) · English (C2)",
  focusGroups: [
    {
      label: "Frontend & UI",
      items: [
        "Angular",
        "React 19",
        "TypeScript",
        "RxJS",
        "Angular Signals",
        "Tailwind CSS",
        "Micro-Frontends",
        "WCAG 2.2",
      ],
    },
    {
      label: "Full-Stack & Data",
      items: [
        "Node.js",
        "Express",
        "Python / FastAPI",
        "PostgreSQL / PostGIS",
        "SQLite (WAL)",
        "REST & SSE",
      ],
    },
    {
      label: "Mobile & Offline",
      items: [
        "React Native",
        "Expo",
        "expo-sqlite",
        "Web Workers",
        "WebCrypto",
        "Geofencing",
      ],
    },
    {
      label: "Quality & Ops",
      items: [
        "Vitest",
        "Jest",
        "Playwright",
        "Sentry",
        "CI/CD",
        "Docker",
        "Cloudflare Tunnel",
      ],
    },
  ],
};

export const EXPERIENCE: readonly ExperienceItem[] = [
  {
    id: "cognism",
    role: "Software Engineer (Frontend Architecture)",
    organization: "Cognism",
    period: "Apr 2022 – May 2026",
    location: "Remote · B2B Sales Intelligence",
    summary:
      "Led frontend feature architecture, UI library modernizations, and code-review mentorship across Cognism's B2B Prospector App in a distributed micro-frontend codebase.",
    metrics: [
      { label: "Render Overhead", value: "-25%" },
      { label: "UI Migrations", value: "2 Full" },
      { label: "Angular Signals", value: "~70% Core" },
    ],
    outcomes: [
      "Led technical design and delivery of 10+ core Prospector App features across micro-frontends, reducing page-level rendering overhead by ~25% (Chrome/Angular DevTools profiling on data-heavy views).",
      "Drove two consecutive UI-layer migrations (ng-zorro to Kendo UI, then to PrimeNG), building 25+ reusable components that cut UI regressions and styling defects by ~30% (fewer post-release UI/styling tickets tracked in QA).",
      "Migrated ~70% of core legacy NgModules to standalone components with Angular Signals alongside RxJS, cutting boilerplate and change-detection cycles by ~20% (Angular DevTools profiling during standalone + Signals migration).",
      "Mentored 4–5 engineers across 3+ cross-functional squads via architecture-focused reviews (150+ PRs/year), reducing recurring review rework by ~30% (fewer follow-up PR revision rounds).",
    ],
  },
  {
    id: "in2",
    role: "Quality Assurance Engineer",
    organization: "In2 Group",
    period: "2021 – 2022",
    location: "Croatia · Healthcare Software",
    summary:
      "Built automated regression suites and CI/CD quality gates for IBIS, a mission-critical hospital information system.",
    metrics: [
      { label: "Manual Regression", value: "-40%" },
      { label: "Release Cycles", value: "-25%" },
      { label: "Automated Cases", value: "100+" },
    ],
    outcomes: [
      "Authored 100+ automated regression and performance test cases, reducing manual regression effort by ~40% and shortening release cycles by ~25%.",
      "Integrated unit and acceptance gates directly into CI/CD pipelines, catching ~30% more interoperability defects pre-release and documenting 30+ critical defects during hospital rollouts.",
    ],
  },
  {
    id: "algebra",
    role: "Guest Frontend Lecturer",
    organization: "Algebra University",
    period: "Invited Lecturer",
    location: "Croatia",
    summary:
      "Invited to teach Frontend Development—covering modern websites, web applications, and web design fundamentals.",
    metrics: [
      { label: "Focus", value: "Frontend Arch" },
      { label: "Type Modeling", value: "Strict TS" },
      { label: "Delivery", value: "Invited" },
    ],
    outcomes: [
      "Bridged computer science fundamentals with production component architecture, strict TypeScript modeling, and pragmatic testing.",
    ],
  },
  {
    id: "msc-cs",
    role: "Master of Science (M.S.) in Computer Science",
    organization: "Juraj Dobrila University, Pula",
    period: "MSc Computer Science",
    location: "Pula, Croatia",
    summary:
      "Graduate computer science studies; bilingual delivery in Croatian (Native) and English (C2).",
    metrics: [
      { label: "Degree", value: "MSc CS" },
      { label: "Languages", value: "HR · EN C2" },
      { label: "Base", value: "Pula, HR" },
    ],
    outcomes: [
      "Applied algorithms, spatial indexing, cryptography, and systems engineering across production web, mobile, and bare-metal projects.",
    ],
  },
];

export const ARCHITECTURE_NODES: readonly ArchitectureNode[] = [
  {
    id: "tunnel",
    step: "01",
    title: "Cloudflare Tunnel",
    subtitle: "Zero-open-port TLS ingress · HTTP/2",
    detail:
      "Terminates HTTPS on residential fiber via cloudflared (--protocol http2) without router port-forwarding, forwarding unbuffered SSE frames and Cloudflare geolocation headers to localhost. An optional Cloudflare Worker static edge failover mirror (edge-failover/worker.js, ready for edge deployment) can serve a static portfolio/CV snapshot if the Mi 9T origin goes offline.",
    sourceFile: "server.js",
    sourceUrl: PHONE_CLOUD_ACTUATOR_URL,
  },
  {
    id: "termux",
    step: "02",
    title: "Termux (runit)",
    subtitle: "Android 17 (Custom Pixel ROM) · portfolio-api + cf-tunnel",
    detail:
      "Runs on an unlocked-bootloader, unrooted Android 17 custom Pixel ROM supervised by native termux-services (runit) because PM2 crash-loops on Android 17 /proc/uptime restrictions. Bootstraps Node with --import ./instrument.js before ESM static imports hoist.",
    sourceFile: "instrument.js",
    sourceUrl: PHONE_CLOUD_INSTRUMENT_URL,
  },
  {
    id: "node",
    step: "03",
    title: "Node 22 / node:sqlite",
    subtitle: "Loopback Express · WAL · 90d TTL",
    detail:
      "Express binds strictly to loopback, serves ./public (<200 KB gz JS), logs daily-salted SHA-256 Tier-1 visits into WAL-mode pings.db with 90-day auto-pruning, and streams SSE telemetry every 2.5s.",
    sourceFile: "server.js",
    sourceUrl: PHONE_CLOUD_ACTUATOR_URL,
  },
  {
    id: "hardware",
    step: "04",
    title: "Android 17 Intent / Camera Motor",
    subtitle: "execFile('am') · 3500ms · HOME",
    detail:
      "Actuates the front pop-up camera via argument-safe execFile('am', ...) with zero shell interpolation, holds 3500ms, returns HOME, and dispatches Telegram Bot #1 alerts with live quick-replies.",
    sourceFile: "server.js",
    sourceUrl: PHONE_CLOUD_ACTUATOR_URL,
  },
];

export const ARCHITECTURE_TRADEOFFS: readonly ArchitectureTradeoff[] = [
  {
    id: "battery-cap",
    title: "80% Charge Cap & runit Supervision",
    shortLabel: "01 Battery & runit",
    relatedNodeId: "termux",
    constraint:
      "Continuous USB power accelerates Li-ion swelling, and PM2 crash-loops on Android 17 due to /proc/uptime restrictions.",
    decision:
      "Capped battery charging at 80%, exposed live batteryTempC over SSE, and run Express + cloudflared under native runit services.",
  },
  {
    id: "dual-rate-limit",
    title: "No-Shell Camera Intent & Rate Limits",
    shortLabel: "02 Camera & Limits",
    relatedNodeId: "hardware",
    constraint:
      "Android 17 background camera restrictions break termux-camera-photo (0-byte files), while stepper motors wear under burst traffic.",
    decision:
      "Actuate via execFile('am', ...) with zero shell interpolation, guarded by a 60s global mutex + cooldown and 2 req / 15m per-IP limit.",
  },
  {
    id: "privacy-tiering",
    title: "Two-Tier Privacy-Minimized Analytics & 90-Day Pruning",
    shortLabel: "03 GDPR & Pruning",
    relatedNodeId: "tunnel",
    constraint:
      "Understand recruiter traffic without storing raw visitor IPs or dropping tracking cookies before explicit consent.",
    decision:
      "Tier 1 logs daily-salted SHA-256 pseudonymous hashes (previous-day salts discarded at UTC rollover) and Cloudflare city/country headers; Tier 2 cookies, beacons, and Sentry Replay stay gated until Accept. Visits/events are deleted and ping text fields scrubbed after 90 days.",
  },
  {
    id: "single-origin",
    title: "Pure-JS ARM64 Stack & Lean Bandwidth",
    shortLabel: "04 Pure-JS & <200KB",
    relatedNodeId: "node",
    constraint:
      "Residential home upload bandwidth is constrained, and Termux ARM64 lacks reliable native C++ addon builds during deploys.",
    decision:
      "Use built-in node:sqlite + pure-JS npm deps only, co-host Vite output in ./public, and enforce a strict < 200 KB gzipped initial JS gate.",
  },
  {
    id: "no-live-feed",
    title: "Why No Live Camera Feed? (Intentional Privacy Boundary)",
    shortLabel: "05 No Live Feed",
    relatedNodeId: "hardware",
    constraint:
      "Visitors reasonably wonder if the motor really moves, yet streaming a live home camera leaks room occupancy/NDAs, violates bystander GDPR, saturates residential upload, invites motor-wear scraping, and Android 17 blocks background capture.",
    decision:
      "Keep the lens covered and mic blocked system-wide by design; instead expose a real-time server-side OS intent execution trace, open server.js source for inspection, and optional live Telegram quick-replies when at the desk.",
  },
  {
    id: "single-node-failover",
    title: "Intentional Single-Node Availability & Failover Boundary",
    shortLabel: "06 Single-Node & Offline",
    relatedNodeId: "tunnel",
    constraint:
      "A single desk-hosted phone over residential fiber has no multi-region HA cluster—power loss, ISP outages, or thermal reboots take the live node offline.",
    decision:
      "Embrace single-node honesty rather than faking cloud HA: runit auto-restarts crashed processes locally, and an optional Cloudflare Worker static edge failover mirror (edge-failover/worker.js, ready for edge deployment) can keep the portfolio and CV reachable with a calm failover banner if residential fiber or hardware goes offline.",
  },
];

export const HARDWARE_HARDENING: readonly HardwareHardeningItem[] = [
  {
    id: "charge-cap",
    label: "Li-ion Longevity",
    value: "80% Charge Cap",
    tone: "emerald",
  },
  {
    id: "mic-block",
    label: "System Microphone",
    value: "Blocked OS-Wide",
    tone: "emerald",
  },
  {
    id: "lens-cover",
    label: "Front Optical Lens",
    value: "Physically Covered",
    tone: "amber",
  },
  {
    id: "ssh-deploy",
    label: "SSH Operations",
    value: "Ed25519 Key-Only",
    tone: "neutral",
  },
  {
    id: "pure-js",
    label: "Termux ARM64 Deps",
    value: "Pure-JS + node:sqlite",
    tone: "neutral",
  },
  {
    id: "js-budget",
    label: "Initial JS Gate",
    value: "< 200 KB Gzipped",
    tone: "emerald",
  },
];
