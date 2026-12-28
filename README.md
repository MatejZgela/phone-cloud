# Phone Cloud — Bare-Metal Portfolio (`matejzgela.from.hr`)

[![Mi 9T Status](https://matejzgela.from.hr/api/badge/status.svg)](https://matejzgela.from.hr)
[![Desk Pings](https://matejzgela.from.hr/api/badge/pings.svg)](https://matejzgela.from.hr/#actuator)
[![Mi 9T Uptime](https://matejzgela.from.hr/api/badge/uptime.svg)](https://matejzgela.from.hr/#telemetry)
[![Peak Surge](https://matejzgela.from.hr/api/badge/peak.svg)](https://matejzgela.from.hr/#telemetry)

Live portfolio and hardware telemetry lab for **Matej Žgela** (Senior Frontend, Full-Stack, Product, Forward Deployed & AI Engineer · Pula, Croatia), served over HTTPS from an unrooted 2019 Xiaomi Mi 9T behind a Cloudflare Zero Trust Tunnel.

- **Live site:** https://matejzgela.from.hr/
- **Hiring?** Pop my physical desk camera, explore the interactive engineering labs, or email `mat.zgela@gmail.com`.
- **LLM summary:** https://matejzgela.from.hr/llms.txt
- **Edge failover Worker:** [`edge-failover/README.md`](./edge-failover/README.md)
- **ADRs:** [`docs/adr/`](./docs/adr/)

## Try It From Your Terminal

```bash
# Live ANSI hardware dossier & multi-role summary
curl https://matejzgela.from.hr

# Verify the Ed25519 hash-chained hardware ledger in Node 22 (zero deps)
node -e "import('node:crypto').then(async ({verify,createPublicKey,createHash})=>{const b='https://matejzgela.from.hr';const [j,l]=await Promise.all([fetch(b+'/.well-known/phone-cloud-pubkey.jwk').then(r=>r.json()),fetch(b+'/api/ledger/recent').then(r=>r.json())]);const k=createPublicKey({key:j,format:'jwk'});const e=l.entries||[];for(let i=0;i<e.length;i++){const x=e[i],p=e[i+1];const h=createHash('sha256').update(x.receiptJson).digest('hex');if(h!==x.entryHash)throw new Error('Hash mismatch #'+x.seq);if(p&&x.prevHash!==p.entryHash)throw new Error('Chain break #'+x.seq);if(!verify(null,Buffer.from(x.receiptJson),k,Buffer.from(x.signatureB64,'base64')))throw new Error('Bad sig #'+x.seq)}console.log('OK ('+e.length+'/'+e.length+' Ed25519 signatures + hash chain verified)')})"
```

## MatejOS Interface & Features

A dual-pane desktop workstation paired with a virtual Xiaomi Mi 9T smartphone (`frontend/` — React 19, strict TypeScript, Vite, Tailwind CSS v4, Zustand, `@sentry/react`):

- **Workstation Chrome:** `WorkstationTopBar` (live stream/PoP readout, truthful AC-loss battery banner, `⌘K` Command Palette, `Live Inspector` / Wire X-Ray toggle), `LeftHudPanel` (adaptive role title and tailored impact metrics per lens, quick actions, `HandoffKitMenu`), lazy-loaded `DesktopWideReader` for expanded case study / ADR / lab reading, and `PrintDossier` for clean print/PDF output.
- **Role Lens Switcher:** Instant reordering and tailored metrics across 6 hiring lenses (`all`, `frontend`, `fullstack`, `product`, `fde`, `ai`), also deep-linkable via `/brief/:lens` and custom `/for/:code` hiring briefs.
- **8 MatejOS Apps (`MatejOsShell`):** `Home`, `About`, `Telemetry` (live/24h/7d load, RAM, and temperature oscilloscope + boot/power event ledger), `Actuator` (Ping My Desk + live OS intent trace + signed ledger), `Architecture` (4-node interactive pipeline, 6 tradeoffs, live Edge Failover Chaos Drill), `Case Studies` (10 projects: 5 flagship + 5 additional, with architecture diagrams, ADRs, and a 3-initiative Cognism Engineering Deep Dive), `Experience`, and `Privacy` (GDPR status & instant withdrawal).
- **Keyboard & Inspector Tools:** `CommandPalette` (`Ctrl/Cmd+K`) and lazy-loaded `WireXrayDrawer` (`Ctrl/Cmd+Shift+X` or chassis power button).
- **Shareable Receipts & Private Admin:** Zero-PII Ed25519 receipts at `/r/:pingId` (in-browser WebCrypto verification + downloadable PNG card) and a lazy-loaded, Bearer-protected `/admin` console for analytics, digest dispatch, and hiring-brief management.
- **Zoom-Friendly, Scrollbar-Free Layout:** Viewport-safe scrolling with hidden scrollbars so desktop zoom and mobile pinch-zoom remain navigable without clipping, and an inline status-bar battery pill on mobile when running off AC power (zero floating overlay).

## Interactive Engineering Labs (Lazy-Loaded, 0 KB Initial JS)

- **Cognism Strangler-Fig & 48-Cell Render Lab** (`CognismArchitectureLab.tsx`) — live `ng-zorro` → `Kendo UI` → `PrimeNG` adapter swap preserving state + real React commit profiler (`48/48` vs `1/48`).
- **Staff PR Review Sandbox** (`PrReviewLab.tsx`) — 3 realistic diffs (Angular/RxJS race, Zustand selector storm, Node shell injection) with failure modes, patches, and ego-free mentoring notes.
- **WebCrypto Chunked Envelope Lab** (`WebCryptoChunkLab.tsx`) — Dedicated Web Worker AES-256-GCM + AAD tamper detection.
- **Ray-Casting Geofence & Offline WAL Lab** (`RayCastingGeofenceLab.tsx`) — concave polygon point-in-polygon + queued offline sync.
- **Ed25519 Receipt Verifier & 1-Byte Tamper Demo** (`SignedLedgerPanel.tsx`, `/r/:pingId`) — shareable zero-PII actuation receipts verified live via WebCrypto + Node 22 CLI one-liner.
- **Edge-to-Silicon Wire X-Ray** (`WireXrayDrawer.tsx`, `Ctrl+Shift+X`) — live `/api/xray` echo probe, `Server-Timing`, buffered Web Vitals (`PerformanceObserver`), and raw 30-frame SSE ring.

## Architecture (Modular Pure-JS Backend)

```text
Browser / Recruiter / curl
        │ HTTPS (zero open router ports)
        ▼
Cloudflare Edge Worker (edge-failover/worker.js)
        │ 5s micro-cache /api/telemetry/snapshot + ?failover_drill=1 Chaos Drill
        │ static failover → Cloudflare Pages mirror (phone-cloud-mirror.pages.dev)
        ▼
Cloudflare Zero Trust Tunnel (--protocol http2)
        │ unbuffered SSE + geo headers + CF-Connecting-IP
        ▼
Xiaomi Mi 9T (Android 17 custom ROM · Termux · runit)
        ├── server.js (composition root, 127.0.0.1:3000, --import ./instrument.js)
        │     ├── src/telemetry-broker.js  # Shared 2.5s SSE, 60s RPM surge ring, 7d samples, AC/battery power transitions
        │     ├── src/hardware-actuator.js # execFile("am") pop-up motor + termux-battery-status + plugged-state detection
        │     ├── src/telegram-bot.js      # 3-bot integration:
        │     │                            #   Bot #1: desk pings, inline acks, /desk|/coding|/away|/quiet
        │     │                            #   Bot #2: scheduled daily analytics digest & /for/:code brief radar
        │     │                            #   Bot #3: HMAC-verified Cal.com booking webhook alerts
        │     ├── src/analytics.js         # Daily-salted SHA-256 Tier 1 · opt-in Tier 2
        │     ├── src/db.js                # node:sqlite (WAL), Ed25519 keys, hiring_briefs, bookings
        │     ├── src/meta-renderer.js     # Dynamic OG tags, SVG badges, curl ANSI card
        │     └── src/utils.js             # Sanitization, timing-safe auth, canonical JSON
        └── ./public (React 19 + strict TS + Vite SPA, <200 KB gz initial JS)
```

## Key API Endpoints

| Endpoint | Purpose |
| :--- | :--- |
| `GET /api/telemetry` | Shared 2.5s SSE stream (`message`, `ping_trace`, `ping_ack`, `ping_quota`, `power_transition`) |
| `GET /api/telemetry/snapshot` | Viral-spike snapshot fallback (5s edge micro-cache) |
| `GET /api/telemetry/history?window=24h\|7d` | Persisted metrics, `bootEvents` (including `power_failover` / `power_restored`), and actuation `pingTimestamps` |
| `GET /api/xray` | Safe echo probe (DB latency, event-loop p50/p99, V8 heap, `Server-Timing`) |
| `GET /api/ping-status` | Current per-IP quota and global motor cooldown status |
| `POST /api/ping-desk` | Protected camera actuator (JSON + same-origin CSRF check, 60s cooldown, daily cap, `2/15m` per IPv4 or IPv6 `/64`, server-generated `pingId`) |
| `GET /api/ledger/recent` & `GET /api/receipt/:pingId` | Zero-PII Ed25519 hash-chained hardware receipts |
| `GET /.well-known/phone-cloud-pubkey.jwk` | Public Ed25519 JWK used by browsers and the Node 22 CLI verifier |
| `GET /api/badge/:kind.svg` | Live SVG telemetry badges (`status`, `pings`, `uptime`, `peak`) |
| `GET /for/:code`, `/brief/:lens`, `/p/:slug`, `/r/:pingId` | Crawler-visible deep links with dynamic live `og:*` metadata |
| `POST /api/consent` & `POST /api/event` | Opt-in Tier 2 cookie consent gate and allowlisted interaction beacons |
| `GET /admin` & `GET /api/admin/stats` | Private Bearer-protected admin console and analytics (`Cache-Control: no-store`) |
| `POST /api/admin/send-digest` | On-demand analytics digest dispatch via Telegram Bot #2 |
| `GET\|POST\|DELETE /api/admin/briefs` | Manage expiring `/for/:code` hiring briefs and funnel counts |
| `POST /api/webhooks/cal` | HMAC-SHA256 verified Cal.com booking webhook routed to Telegram Bot #3 |

## Security & Privacy Model

- **Loopback-only ingress:** Express binds strictly to `127.0.0.1:${PORT || 3000}` behind Cloudflare Tunnel.
- **No-shell hardware actuator:** `execFile("am", ...)` with zero shell interpolation. Enforces `Content-Type: application/json` (`415`) and same-origin / `Sec-Fetch-Site` CSRF checks (`403`), 60s global cooldown, configurable global `DAILY_PING_CAP` (default `120/day UTC`), and `2/15m` per-IP rate limiting normalized to IPv6 `/64` subnets. Receipt `pingId`s are always generated server-side with a `UNIQUE` SQLite index (client `traceId` stays ephemeral for SSE correlation only).
- **Truthful telemetry:** Power-loss alerts report actual `termux-battery-status` plug state and percentage only — no guessed runtime estimates.
- **Strict GDPR hygiene:** Front lens covered, mic blocked system-wide, zero raw IPs stored (daily-salted SHA-256), Tier 2 cookies & Sentry Replay strictly opt-in, zero visitor PII in public receipts or hiring briefs, explicit Privacy Policy disclosures for `/for/:code` Telegram alerts and Cal.com booking webhooks, and 90-day retention pruning.
- **Admin & webhook auth:** Constant-time SHA-256 `timingSafeEqual` verification for `Authorization: Bearer <ADMIN_TOKEN>` and `X-Cal-Signature-256`, failing closed (`503`) when secrets are unset.

## CI/CD & Production Operations

- **Pull Request CI (`.github/workflows/ci.yml`):** Runs 95 automated tests across backend/worker (43), frontend Vitest (44), and Playwright E2E on desktop + mobile Chromium (8), plus `tsc`, ESLint, production build, and the `< 200 KB` gzipped initial JS budget on Node 22.
- **Zero-Trust CD (`.github/workflows/deploy.yml`):** On push to `master`/`main` (or manual `workflow_dispatch`), runs backend/worker (43) and frontend Vitest (44) suites, enforces the bundle budget, deletes sourcemaps from `dist/`, deploys the static mirror with matching security headers (`frontend/public/_headers`) and `MatejZgela_CV.pdf` to Cloudflare Pages (`phone-cloud-mirror`), deploys `edge-failover/worker.js` (also enforcing security headers on mirror responses), uploads to `.staging/` and atomically swaps `public/` and `src/` on the Mi 9T (retaining `.prev` for rollback) over Cloudflare Access SSH with a pinned host key, restarts `portfolio-api` under `runit`, and runs zero-trigger live probes including matching SHA-256 checksum verification of `MatejZgela_CV.pdf` on both origin and mirror.

## Local Development & Verification

Copy `.env.example` to `.env` (repo root) and `frontend/.env.example` to `frontend/.env.local` before running locally (do not commit `.env`, `frontend/.env.local`, or `pings.db`).

```bash
# Backend + Edge Failover Worker checks & tests (repo root: 43 tests across server, upgrades, worker)
npm ci
npm run check
npm test

# Frontend checks, tests, and production build (44 Vitest tests across 8 suites + 8 Playwright E2E tests)
cd frontend
npm ci
npx tsc -b --noEmit
npm run lint
CI=true npm test          # Windows PowerShell: $env:CI='true'; npm test
npm run build
npm run test:e2e
```
