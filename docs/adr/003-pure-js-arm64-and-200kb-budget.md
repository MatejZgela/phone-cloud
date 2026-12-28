# ADR 003: Pure-JS Termux ARM64 Dependencies & `< 200 KB` Gzipped JS Budget

- **Status:** Accepted
- **Date:** 2026

## Context
The production server is a 2019 Snapdragon 730 phone on residential Wi-Fi upload bandwidth without a reliable desktop C++ build toolchain inside unrooted Termux.

## Options Rejected
1. **Native C++ npm addons (`better-sqlite3`, `sharp`, `@sentry/profiling-node`):** Require `node-gyp` compilation and break cleanly reproducible `npm ci --omit=dev` deploys on Termux ARM64.
2. **Unbounded frontend bundles:** Heavy charting/animation libraries inflate initial JS transfer and degrade TTFB/LCP over residential uplink.

## Decision
- Restrict root backend dependencies strictly to pure-JS packages (`@sentry/node`, `dotenv`, `express`, `express-rate-limit`) plus Node 22 built-ins (`node:sqlite`, `node:crypto`, `node:perf_hooks`, `node:net`).
- Enforce a `< 200 KB` gzipped initial JS budget in both `.github/workflows/ci.yml` and `.github/workflows/deploy.yml`, keeping all heavy interactive labs (`WebCryptoChunkLab`, `RayCastingGeofenceLab`, `CognismArchitectureLab`, `PrReviewLab`), `ReceiptView`, `AdminDashboard`, and `WireXrayDrawer` strictly `React.lazy`.
- Front `/api/telemetry/snapshot` with a 5-second Cloudflare Worker edge micro-cache so viral spikes never saturate Pula's uplink.

## Consequences
- Predictable ARM64 installs and fast cold loads even during traffic spikes.
