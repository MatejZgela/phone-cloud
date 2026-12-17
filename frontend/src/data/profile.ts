export const PHONE_CLOUD_REPO_URL = "https://github.com/MatejZgela/phone-cloud";
export const PHONE_CLOUD_ACTUATOR_URL =
  "https://github.com/MatejZgela/phone-cloud/blob/main/server.js";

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
}

export interface ArchitectureTradeoff {
  readonly id: string;
  readonly title: string;
  readonly shortLabel: string;
  readonly relatedNodeId: string;
  readonly constraint: string;
  readonly decision: string;
}

export interface EngineeringProofItem {
  readonly id: string;
  readonly index: string;
  readonly eyebrow: string;
  readonly title: string;
  readonly metric: string;
  readonly summary: string;
}

export interface ScrollChapterMeta {
  readonly id: string;
  readonly code: string;
  readonly label: string;
  readonly eyebrow: string;
  readonly heading: string;
  readonly description: string;
}

export const PROFILE: ProfileData = {
  name: "Matej Žgela",
  role: "Senior Frontend & Full-Stack Software Engineer",
  location: "Pula, Croatia",
  availabilityLabel: "Pula, HR · Global Remote & Relocation Open (EU / UK / US)",
  summary:
    "Software engineer combining 4 years of enterprise micro-frontend architecture, UI library migrations, and mentoring at Cognism with offline-first mobile systems, applied cryptography, and full-stack product delivery.",
  secondarySummary:
    "This portfolio runs on a 2019 Xiaomi Mi 9T on my desk in Pula—streaming live hardware telemetry over SSE and letting visitors actuate its physical pop-up camera.",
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
    { label: "Cognism (2022–2026)", value: "Micro-Frontends & UI Systems" },
    { label: "In2 Group (2021–2022)", value: "QA Automation & CI/CD" },
    { label: "Education & Teaching", value: "MSc CS · Algebra Lecturer" },
    { label: "Production Host", value: "Xiaomi Mi 9T · Node 22" },
  ],
};

export const EXPERIENCE: readonly ExperienceItem[] = [
  {
    id: "cognism",
    role: "Software Engineer (Frontend Architecture)",
    organization: "Cognism",
    period: "2022 – 2026",
    location: "Remote · B2B Sales Intelligence",
    summary:
      "Led frontend feature architecture, UI library modernizations, and code-review mentorship across Cognism's B2B Prospector App in a distributed micro-frontend codebase.",
    metrics: [
      { label: "Render Overhead", value: "-25%" },
      { label: "UI Migrations", value: "2 Full" },
      { label: "Angular Signals", value: "~70% Core" },
    ],
    outcomes: [
      "Led technical design and delivery of 10+ core Prospector App features across micro-frontends, reducing page-level rendering overhead by ~25%.",
      "Drove two consecutive UI-layer migrations (ng-zorro to Kendo UI, then to PrimeNG), building 25+ reusable components that cut UI regressions and styling defects by ~30%.",
      "Migrated ~70% of core legacy NgModules to standalone components with Angular Signals alongside RxJS, cutting boilerplate and change-detection cycles by ~20%.",
      "Mentored 4–5 engineers through architecture-focused reviews (150+ PRs/year), reducing recurring review rework by ~30% across 3+ cross-functional squads.",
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
    id: "browser",
    step: "01",
    title: "Visitor Browser",
    subtitle: "React 19 · Zustand · Sentry",
    detail:
      "Single-origin bundle under 200 KB gzipped. Shares one singleton EventSource with exponential backoff and consent-gated Session Replay.",
  },
  {
    id: "tunnel",
    step: "02",
    title: "Cloudflare Tunnel",
    subtitle: "Zero-open-port TLS ingress",
    detail:
      "Terminates HTTPS on residential fiber via mi9t-pula without router port-forwarding, adding visitor geolocation headers.",
  },
  {
    id: "mi9t",
    step: "03",
    title: "Xiaomi Mi 9T (127.0.0.1:3000)",
    subtitle: "Android 17 · Termux · runit · Node 22",
    detail:
      "Supervised by termux-services (runit), serves ./public, logs daily-salted analytics, and streams SSE telemetry every 2.5s.",
  },
  {
    id: "hardware",
    step: "04",
    title: "Actuator, SQLite & Dual Bots",
    subtitle: "am start · node:sqlite · Telegram",
    detail:
      "Fires secure front-camera intent via execFile (3.5s -> HOME), stores 90-day-pruned rows in pings.db, and dispatches Bot #1 pings & Bot #2 digests.",
  },
];

export const ARCHITECTURE_TRADEOFFS: readonly ArchitectureTradeoff[] = [
  {
    id: "battery-cap",
    title: "80% Charge Cap & runit Supervision",
    shortLabel: "01 Battery & runit",
    relatedNodeId: "mi9t",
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
    title: "Two-Tier GDPR Analytics & 90-Day Pruning",
    shortLabel: "03 GDPR & Pruning",
    relatedNodeId: "tunnel",
    constraint:
      "Understand recruiter traffic without storing raw visitor IPs or dropping tracking cookies before explicit consent.",
    decision:
      "Tier 1 logs daily-salted SHA-256 hashes and Cloudflare city/country headers; Tier 2 cookies, beacons, and Sentry Replay stay gated until Accept.",
  },
  {
    id: "single-origin",
    title: "Pure-JS ARM64 Stack & Lean Bandwidth",
    shortLabel: "04 Pure-JS & <200KB",
    relatedNodeId: "browser",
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
      "Keep the lens covered and mic blocked system-wide by design; instead expose a real-time SSE actuation trace, open server.js source for inspection, and optional live Telegram quick-replies when at the desk.",
  },
];

export const ENGINEERING_PROOF: readonly EngineeringProofItem[] = [
  {
    id: "cognism-arch",
    index: "01",
    eyebrow: "COGNISM · 2022–2026",
    title: "Micro-Frontend Architecture & UI Systems",
    metric: "4 yrs · 150+ PRs/yr",
    summary:
      "Led 10+ Prospector App features (-25% render overhead), drove two UI migrations (ng-zorro -> Kendo UI -> PrimeNG, 25+ shared components), migrated ~70% of NgModules to standalone Signals, and mentored 4-5 engineers.",
  },
  {
    id: "production-rigor",
    index: "02",
    eyebrow: "PRODUCTION RIGOR",
    title: "Observability, GDPR & Lean Budgets",
    metric: "< 200 KB gz · 90d TTL",
    summary:
      "Full-stack Sentry tracing, two-tier GDPR analytics without raw IPs, strict residential upload budgets, and CI/CD quality engineering roots from In2 Group healthcare systems.",
  },
  {
    id: "cs-teaching",
    index: "03",
    eyebrow: "FOUNDATIONS & TEACHING",
    title: "MSc CS & Algebra University Lecturer",
    metric: "MSc CS · Pula, HR",
    summary:
      "Graduate Computer Science foundations paired with invited Frontend Development lecturing at Algebra University—applied cryptography, offline-first mobile, and spatial indexing.",
  },
];

export const SCROLL_CHAPTERS: readonly ScrollChapterMeta[] = [
  {
    id: "top",
    code: "01",
    label: "Overview",
    eyebrow: "01 // BARE-METAL PHONE CLOUD",
    heading: "HOSTED ON THE HARDWARE.",
    description:
      "Serving live SSE telemetry, hardware actuation trace, and production-grade observability from an unrooted 2019 Xiaomi Mi 9T phone in Pula, Croatia. Zero cloud, zero fluff, true bare-metal resilience.",
  },
  {
    id: "telemetry-story",
    code: "02",
    label: "Telemetry",
    eyebrow: "02 // LIVE SSE TELEMETRY",
    heading: "REAL HARDWARE. LIVE SIGNAL.",
    description:
      "One singleton EventSource streams live battery thermals, RAM, load average, and desk pings every 2.5s over residential fiber via Cloudflare Zero Trust (mi9t-pula)—with exponential backoff and an 80% Li-ion charge cap.",
  },
  {
    id: "architecture",
    code: "03",
    label: "Architecture",
    eyebrow: "03 // ZERO-PORT TOPOLOGY",
    heading: "ARCHITECTURE OF THIS PHONE.",
    description:
      "Zero cloud VMs and zero open router ports. Every HTTP request, SSE frame, and pop-up camera intent terminates on a 2019 Xiaomi Mi 9T running Termux, runit, and Node 22.",
  },
  {
    id: "ping",
    code: "04",
    label: "Actuator",
    eyebrow: "04 // PHYSICAL ACTUATOR · PULA, HR",
    heading: "PING THE DESK.",
    description:
      "Trigger the motorized front pop-up camera on the Mi 9T sitting on my desk in Pula. Lens physically covered, mic blocked system-wide, every step traced live over SSE.",
  },
  {
    id: "projects",
    code: "05",
    label: "Case Studies",
    eyebrow: "05 // PRODUCTION CASE STUDIES",
    heading: "PRODUCTION SYSTEMS.",
    description:
      "Scroll through flagship systems framed by Problem -> Architecture -> Key Tradeoffs across bare-metal hardware, zero-knowledge cryptography, geospatial mobile, IoT, and pure-TS engines.",
  },
  {
    id: "experience",
    code: "06",
    label: "Experience",
    eyebrow: "06 // CAREER EVIDENCE & CREDENTIALS",
    heading: "CAREER EVIDENCE.",
    description:
      "Four years leading enterprise micro-frontend architecture at Cognism, healthcare CI/CD automation at In2 Group, Algebra University lecturing, and MSc Computer Science.",
  },
];
