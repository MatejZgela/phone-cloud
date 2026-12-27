import { escapeHtml, escapeXml, formatCompactUptime } from "./utils.js";

export const LENS_OG_COPY = {
  all: {
    title: "Matej Žgela — Senior FE, Full-Stack, Product, FDE & AI Engineer",
    description:
      "4 yrs Cognism · MSc CS · Pula, Croatia. Live bare-metal portfolio running on a 2019 Xiaomi Mi 9T.",
  },
  frontend: {
    title: "Matej Žgela — Frontend Architecture Brief (Angular / React / Signals)",
    description:
      "2 UI migrations (ng-zorro → Kendo → PrimeNG), ~70% Signals, -25% render overhead, 7.65 KB gz LCP.",
  },
  fullstack: {
    title: "Matej Žgela — Full-Stack & Systems Brief (Node 22 / FastAPI / PostGIS)",
    description:
      "End-to-end systems: <15ms PostGIS RLS, SQLite WAL, bare-metal Android 17 server, 97+ automated tests.",
  },
  product: {
    title: "Matej Žgela — Product Engineering Brief",
    description:
      "10+ shipped B2B revenue features at Cognism, -30% UI QA tickets, zero WCAG 2.2 AA violations.",
  },
  fde: {
    title: "Matej Žgela — Forward Deployed Engineering Brief",
    description:
      "Unrooted Android 17 hardware deployment, offline-first field sync, Algebra University guest lecturer.",
  },
  ai: {
    title: "Matej Žgela — AI & Applied Engineering Brief",
    description:
      "Gemini document-matching workflows, zero-knowledge WebCrypto vault, MSc Computer Science.",
  },
};

export const PROJECT_OG_COPY = {
  "cognism-architecture": {
    title: "Cognism Micro-Frontend & UI Platform — Matej Žgela",
    description:
      "4 yrs leading B2B Prospector App architecture, 2 UI library migrations, ~70% Signals modernization.",
  },
  "phone-cloud": {
    title: "Bare-Metal Phone Cloud (Xiaomi Mi 9T) — Matej Žgela",
    description:
      "Live portfolio served from an unrooted 2019 phone on Node 22, SQLite WAL, Ed25519 receipts, and SSE.",
  },
  "client-portal-ai": {
    title: "Client Portal AI — Zero-Knowledge Vault + Gemini Workflows",
    description:
      "Web Worker RSA-4096 + 10 MB chunked AES-256-GCM encryption paired with Gemini AI onboarding workflows.",
  },
  crewsignum: {
    title: "CrewSignum — Offline-First Field Sync & <15ms PostGIS RLS",
    description:
      "React Native + expo-sqlite WAL + on-device ray-casting geofencing for zero-signal construction sites.",
  },
  "protaxi-pula": {
    title: "ProTaxi Pula — 7.65 KB gz Initial JS & 0 WCAG 2.2 AA Issues",
    description:
      "High-speed booking site (972ms LCP, 0.0135 CLS) verified by axe-core & Playwright.",
  },
};

export function renderInjectedHtml(template, meta = {}) {
  let html = template;
  if (meta.title) {
    const t = escapeHtml(meta.title);
    html = html.replace(/<title>[^<]*<\/title>/i, `<title>${t}</title>`);
    html = html.replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${t}" />`,
    );
    html = html.replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${t}" />`,
    );
  }
  if (meta.description) {
    const d = escapeHtml(meta.description);
    html = html.replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${d}" />`,
    );
    html = html.replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${d}" />`,
    );
    html = html.replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${d}" />`,
    );
  }
  if (meta.url) {
    const u = escapeHtml(meta.url);
    html = html.replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:url" content="${u}" />`,
    );
    html = html.replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
      `<link rel="canonical" href="${u}" />`,
    );
  }
  if (meta.briefJson) {
    const attrVal = escapeHtml(JSON.stringify(meta.briefJson));
    const tag = `<meta name="phone-cloud-brief" content="${attrVal}" />`;
    html = /<\/head>/i.test(html)
      ? html.replace(/<\/head>/i, `  ${tag}\n  </head>`)
      : `${tag}${html}`;
  }
  return html;
}

export function renderBadgeSvg(kind, telemetry, peakSurge) {
  const tempText =
    telemetry?.batteryTempC != null ? `${telemetry.batteryTempC.toFixed(1)}°C` : "N/A";
  const batText = telemetry?.batteryPct != null ? `${Math.round(telemetry.batteryPct)}%` : "80%";
  const pings = telemetry?.totalPings ?? 0;
  const uptime = telemetry ? formatCompactUptime(telemetry.uptimeSec) : "LIVE";
  const peakRpm = peakSurge?.peakRpm ?? 0;

  let label = "MI 9T PULA";
  let value = `ONLINE · ${tempText} · ${batText}`;
  let color = "#10b981";

  switch (kind) {
    case "pings":
      label = "DESK PINGS";
      value = String(pings);
      color = "#f59e0b";
      break;
    case "uptime":
      label = "MI 9T UPTIME";
      value = uptime;
      color = "#10b981";
      break;
    case "peak":
      label = "PEAK SURGE";
      value = peakRpm > 0 ? `${peakRpm} req/min` : "READY";
      color = "#38bdf8";
      break;
    case "status":
    default:
      if (telemetry?.powerMode === "ups") {
        value = `UPS ${batText} · ${tempText}`;
        color = "#f59e0b";
      }
      break;
  }

  const labelW = Math.max(70, label.length * 7 + 16);
  const valueW = Math.max(60, value.length * 6.8 + 18);
  const totalW = labelW + valueW;
  const lMid = Math.round(labelW / 2);
  const vMid = Math.round(labelW + valueW / 2);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="20" role="img" aria-label="${escapeXml(label)}: ${escapeXml(value)}">
  <rect width="${labelW}" height="20" rx="3" fill="#0c1013"/>
  <rect x="${labelW}" width="${valueW}" height="20" rx="3" fill="${color}"/>
  <rect x="${labelW}" width="4" height="20" fill="${color}"/>
  <g fill="#f4f4f5" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="10.5" font-weight="600">
    <text x="${lMid}" y="13.5">${escapeXml(label)}</text>
    <text x="${vMid}" y="13.5" fill="#07090b">${escapeXml(value)}</text>
  </g>
</svg>`;
}

export function shouldServeTerminalCard(req) {
  const accept = String(req.get("accept") || "").toLowerCase();
  const ua = String(req.get("user-agent") || "");
  if (accept.includes("text/plain")) return true;
  if (accept.includes("text/html")) return false;
  return /^(curl|httpie|wget)\//i.test(ua.trim());
}

export function renderTerminalDossier(telemetry, peakSurge, canonicalHost) {
  const base = `https://${canonicalHost}`;
  const temp = telemetry?.batteryTempC != null ? `${telemetry.batteryTempC.toFixed(1)}°C` : "N/A";
  const bat = telemetry?.batteryPct != null ? `${Math.round(telemetry.batteryPct)}%` : "N/A";
  const ram = telemetry ? `${telemetry.memUsedPct}%` : "N/A";
  const load = telemetry ? telemetry.loadAvg1m.toFixed(2) : "N/A";
  const up = telemetry ? formatCompactUptime(telemetry.uptimeSec) : "N/A";
  const pings = telemetry?.totalPings ?? 0;
  const peak = peakSurge?.peakRpm > 0 ? `${peakSurge.peakRpm} req/min` : "—";
  const mode = telemetry?.powerMode === "ups" ? "LI-ION UPS" : "LIVE AC";

  const G = "\x1b[32m";
  const A = "\x1b[33m";
  const B = "\x1b[1m";
  const D = "\x1b[2m";
  const R = "\x1b[0m";

  return [
    `${G}┌──────────────────────────────────────────────────────────────┐${R}`,
    `${G}│${R}  ${B}MATEJ ŽGELA${R}  ${D}//${R}  ${G}BARE-METAL PHONE CLOUD (XIAOMI MI 9T)${R}      ${G}│${R}`,
    `${G}└──────────────────────────────────────────────────────────────┘${R}`,
    ``,
    `  ${B}Roles:${R}    Senior FE · Full-Stack · Product · FDE · AI Engineer`,
    `  ${B}Location:${R} Pula, Croatia (CET · 4h+ US East · EU/UK Remote)`,
    `  ${B}Track:${R}    4 yrs Cognism (MFE, 2 UI migrations, ~70% Signals) · In2 QA · MSc CS`,
    `  ${B}Stack:${R}    TypeScript · Angular · React 19 · Node 22 · FastAPI · PostGIS · AI`,
    ``,
    `  ${A}LIVE HARDWARE STATUS (${mode})${R}`,
    `  temp=${G}${temp}${R}  bat=${bat} (80% cap)  ram=${ram}  load=${load}  up=${up}  pings=${A}${pings}${R}  peak=${peak}`,
    ``,
    `  ${B}Links:${R}`,
    `    Portfolio  ${base}`,
    `    CV (PDF)   ${base}/MatejZgela_CV.pdf`,
    `    GitHub     https://github.com/MatejZgela/phone-cloud`,
    `    LinkedIn   https://www.linkedin.com/in/matej-zgela/`,
    `    Email      mat.zgela@gmail.com`,
    ``,
    `  ${B}Try it live from your terminal:${R}`,
    `    ${D}# Inspect Ed25519 signed ledger${R}`,
    `    curl -s ${base}/api/ledger/recent`,
    ``,
    `    ${D}# Pop the physical camera on Matej's desk in Croatia (60s cooldown)${R}`,
    `    curl -s -X POST ${base}/api/ping-desk -H "Content-Type: application/json" \\`,
    `      -d '{"intent":"hiring","sender":"CLI Engineer","note":"Hello from curl!"}'`,
    ``,
  ].join("\n");
}
