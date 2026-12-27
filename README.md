# Phone Cloud — Bare-Metal Portfolio (`matejzgela.from.hr`)

[![Mi 9T Status](https://matejzgela.from.hr/api/badge/status.svg)](https://matejzgela.from.hr)
[![Desk Pings](https://matejzgela.from.hr/api/badge/pings.svg)](https://matejzgela.from.hr/#actuator)
[![Mi 9T Uptime](https://matejzgela.from.hr/api/badge/uptime.svg)](https://matejzgela.from.hr/#telemetry)
[![Peak Surge](https://matejzgela.from.hr/api/badge/peak.svg)](https://matejzgela.from.hr/#telemetry)

Live portfolio and hardware telemetry lab for **Matej Žgela** (Senior Frontend, Full-Stack, Product, Forward Deployed & AI Engineer · Pula, Croatia), served over HTTPS from an unrooted 2019 Xiaomi Mi 9T behind a Cloudflare Zero Trust Tunnel.

- **Live site:** https://matejzgela.from.hr/
- **Hiring?** Pop my physical desk camera, try the interactive engineering labs, or email `mat.zgela@gmail.com`.
- **LLM summary:** https://matejzgela.from.hr/llms.txt
- **Edge failover Worker:** [`edge-failover/README.md`](./edge-failover/README.md)
- **ADRs:** [`docs/adr/`](./docs/adr/)

## Try It From Your Terminal

```bash
# Live ANSI hardware dossier & multi-role summary
curl https://matejzgela.from.hr

# Verify the Ed25519 hash-chained hardware ledger in Node 22 (zero deps)
curl -s https://matejzgela.from.hr/api/ledger/recent | head -c 400
```

## Architecture (Modular Pure-JS Backend)

```text
Browser / Recruiter / curl
        │ HTTPS (zero open router ports)
        ▼
Cloudflare Edge Worker (edge-failover/worker.js)
        │ X-Edge-Failover-Armed: true + 5s micro-cache /api/telemetry/snapshot
        ▼
Cloudflare Zero Trust Tunnel (--protocol http2)
        │ unbuffered SSE + geo headers + CF-Connecting-IP
        ▼
Xiaomi Mi 9T (Android 17 custom ROM · Termux · runit)
        ├── server.js (composition root, 127.0.0.1:3000, --import ./instrument.js)
        │     ├── src/telemetry-broker.js  # Shared 2.5s SSE, 60s RPM surge ring, 7d samples
        │     ├── src/hardware-actuator.js # execFile("am") pop-up motor + 4,000mAh Li-Ion UPS
        │     ├── src/telegram-bot.js      # Bot #1 pings & /desk|/quiet · Bot #2 digest/radar
        │     ├── src/analytics.js         # Daily-salted SHA-256 Tier 1 · opt-in Tier 2
        │     ├── src/db.js                # node:sqlite (WAL), Ed25519 keys, hiring_briefs
        │     ├── src/meta-renderer.js     # Dynamic OG tags, SVG badges, curl ANSI card
        │     └── src/utils.js             # Sanitization, timing-safe auth, canonical JSON
        └── ./public (React 19 + strict TS + Vite SPA, <200 KB gz initial JS)
```

## Interactive Engineering Labs (Lazy-Loaded, 0 KB Initial JS)

- **Cognism Strangler-Fig & 48-Cell Render Lab** (`CognismArchitectureLab.tsx`) — live `ng-zorro` → `Kendo UI` → `PrimeNG` adapter swap preserving state + real React commit profiler (`48/48` vs `1/48`).
- **Staff PR Review Sandbox** (`PrReviewLab.tsx`) — 3 realistic diffs (Angular/RxJS race, Zustand selector storm, Node shell injection) with failure modes, patches, and ego-free mentoring notes.
- **WebCrypto Chunked Envelope Lab** (`WebCryptoChunkLab.tsx`) — Dedicated Web Worker AES-256-GCM + AAD tamper detection.
- **Ray-Casting Geofence & Offline WAL Lab** (`RayCastingGeofenceLab.tsx`) — concave polygon point-in-polygon + queued offline sync.
- **Ed25519 Receipt Verifier & 1-Byte Tamper Demo** (`SignedLedgerPanel.tsx`, `/r/:pingId`) — shareable zero-PII actuation receipts verified live via WebCrypto + Node 22 CLI one-liner.
- **Edge-to-Silicon Wire X-Ray** (`WireXrayDrawer.tsx`, `Ctrl+Shift+X`) — live `/api/xray` echo probe, `Server-Timing`, buffered Web Vitals (`PerformanceObserver`), and raw 30-frame SSE ring.

## Key API Endpoints

| Endpoint | Purpose |
| :--- | :--- |
| `GET /api/telemetry` | Shared 2.5s SSE stream (`message`, `ping_trace`, `ping_ack`, `ping_quota`, `power_transition`) |
| `GET /api/telemetry/snapshot` | Viral-spike snapshot fallback (5s edge micro-cache) |
| `GET /api/telemetry/history?window=24h\|7d` | Persisted metrics, `bootEvents`, and actuation `pingTimestamps` |
| `GET /api/xray` | Safe echo probe (DB latency, event-loop p50/p99, V8 heap, `Server-Timing`) |
| `GET /api/ledger/recent` & `GET /api/receipt/:pingId` | Zero-PII Ed25519 hash-chained hardware receipts |
| `GET /api/badge/:kind.svg` | Live SVG telemetry badges (`status`, `pings`, `uptime`, `peak`) |
| `GET /for/:code`, `/brief/:lens`, `/p/:slug`, `/r/:pingId` | Crawler-visible deep links with dynamic live `og:*` metadata |
| `POST /api/ping-desk` | Protected camera actuator (60s global cooldown → `2/15m` per-IP limit) |

## Security & Privacy Model

- **Loopback-only ingress:** Express binds strictly to `127.0.0.1:${PORT || 3000}` behind Cloudflare Tunnel.
- **No-shell hardware actuator:** `execFile("am", ...)` with zero shell interpolation. Global cooldown runs before per-IP rate limiting.
- **Strict GDPR hygiene:** Front lens covered, mic blocked system-wide, zero raw IPs stored (daily-salted SHA-256), Tier 2 cookies & Sentry Replay strictly opt-in, zero visitor PII in public receipts or hiring briefs, 90-day retention pruning.

## Local Development & Verification

Copy `.env.example` to `.env` before running locally (do not commit `.env` or `pings.db`).

```bash
# Backend checks & tests (repo root)
npm ci
npm run check
npm test

# Edge Failover Worker tests
node --test edge-failover/*.test.js

# Frontend checks, tests, and production build
cd frontend
npm ci
npx tsc -b --noEmit
npm run lint
npm test
npm run build
```
