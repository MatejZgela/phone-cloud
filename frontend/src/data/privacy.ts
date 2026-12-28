import type { ConsentStatus } from "../stores/useConsentStore";

export interface PrivacySection {
  readonly id: string;
  readonly title: string;
  readonly body: string;
}

export const PRIVACY_CONTROLLER = {
  name: "Matej Žgela",
  location: "Pula, Croatia",
  email: "mat.zgela@gmail.com",
  authorityName: "AZOP (Croatian Personal Data Protection Agency)",
  authorityUrl: "https://azop.hr",
} as const;

export const PRIVACY_SECTIONS: readonly PrivacySection[] = [
  {
    id: "tier-1",
    title: "Tier 1 (Essential & Cookieless — Legitimate Interest, Art. 6(1)(f))",
    body: "Main page loads log Cloudflare country/city/region/timezone headers, referrer/UTM tags, device type, and a daily-salted SHA-256 pseudonymous hash into SQLite on the Mi 9T for data-minimized aggregate traffic insights. Raw IP addresses are never stored. Error monitoring via Sentry runs without PII or Session Replay.",
  },
  {
    id: "tier-2",
    title: "Tier 2 (Strictly Opt-In — Consent, Art. 6(1)(a))",
    body: "Only after clicking Accept, the server sets a first-party pc_vid cookie (HttpOnly, SameSite=Lax), enables masked Sentry Session Replay, and records interaction beacons (cv_download, project_click, external_link).",
  },
  {
    id: "ping-inputs",
    title: "Desk Ping Actuator Inputs",
    body: "Optional sender (max 40 chars) and note (max 120 chars) fields submitted via Ping Desk are stored in SQLite on the Mi 9T and forwarded to Matej's private Telegram bot to deliver the notification. Visitor-submitted text fields (sender, note, and ack reply) are automatically scrubbed from SQLite after 90 days, keeping only the anonymous actuation counter.",
  },
  {
    id: "hiring-briefs",
    title: "Personalized Hiring Brief Links (/for/:code)",
    body: "Opening a custom /for/:code link sends a real-time alert to Matej's private Telegram bot containing the brief label, Cloudflare city/country headers, and device category (desktop or mobile). Raw IP addresses and personal identities are never included.",
  },
  {
    id: "bookings",
    title: "15-Minute Intro Bookings (Cal.com)",
    body: "If you choose to book an intro slot via the external Cal.com link, Cal.com sends a signed webhook (POST /api/webhooks/cal) that forwards the booking details you submitted (name, email, time slot, and notes) to Matej's private Telegram bot. SQLite stores only the anonymous booking event type and optional brief code, auto-deleted after 90 days.",
  },
  {
    id: "processors",
    title: "Third-Party Processors & Self-Hosted Fonts",
    body: "Sub-processors are Cloudflare (TLS tunnel, routing, geo headers), Sentry (error tracking + opt-in Replay), Telegram (desk ping alerts, brief-open alerts, and booking notifications), and Cal.com (optional intro scheduling and booking webhooks when you choose to book). Inter and JetBrains Mono fonts are self-hosted—no external Google Fonts requests are made.",
  },
  {
    id: "retention",
    title: "Retention & Withdrawal",
    body: "Daily hashing salts rotate at UTC midnight and previous-day salts are immediately discarded. Analytics records (visits, events) older than 90 days are automatically deleted, and visitor-submitted ping text fields (sender, note, ack_reply) are scrubbed after 90 days. You can withdraw consent anytime below—clearing pc_vid and immediately stopping Session Replay.",
  },
];

export const ACCEPTABLE_USE_NOTE =
  "This is a personal engineering portfolio provided as-is. Please do not automate, scrape, or abuse the physical camera actuator or API endpoints; global cooldowns and per-IP rate limits apply.";

export interface ConsentStatusMeta {
  readonly badge: string;
  readonly summary: string;
  readonly dotClass: string;
  readonly badgeClass: string;
}

export function getConsentStatusMeta(consent: ConsentStatus): ConsentStatusMeta {
  switch (consent) {
    case "accepted":
      return {
        badge: "OPT-IN · TIER 2",
        summary: "pc_vid cookie, interaction beacons, and masked Sentry Replay are active.",
        dotClass: "bg-emerald-500",
        badgeClass: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
      };
    case "declined":
      return {
        badge: "DECLINED · TIER 1",
        summary: "Declined — cookieless Tier 1 aggregates only; no cookies or Replay.",
        dotClass: "bg-zinc-400",
        badgeClass: "border-white/20 bg-white/5 text-[var(--text-primary)]",
      };
    case "undecided":
      return {
        badge: "DEFAULT · TIER 1",
        summary: "No choice yet — only cookieless Tier 1 aggregates run by default.",
        dotClass: "bg-amber-500",
        badgeClass: "border-amber-500/35 bg-amber-500/10 text-amber-300",
      };
  }
}
