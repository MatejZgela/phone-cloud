# ADR 002: `am` Intent Actuator & Physical Privacy Boundary

- **Status:** Accepted
- **Date:** 2026

## Context
Visitors can trigger a real physical interaction on Matej's Xiaomi Mi 9T desk server (`POST /api/ping-desk`), raising its motorized front pop-up camera for 3.5 seconds while respecting home privacy, GDPR, and motor longevity.

## Options Rejected
1. **`termux-camera-photo`:** Silently writes 0-byte files on Android 17.
2. **Shell interpolation (`exec()`):** Exposes a command-injection surface on a public endpoint.
3. **Live webcam streaming:** Violates home privacy/bystander GDPR, saturates residential upload bandwidth, and wears the stepper motor.

## Decision
- Execute `execFile("am", ...)` with zero shell interpolation (`STILL_IMAGE_CAMERA_SECURE` front facing `1` → wait `3500ms` → `HOME`).
- Reject non-JSON requests (`Content-Type: application/json`, `415`) and cross-origin / `Sec-Fetch-Site: cross-site` CSRF attempts (`403`) before body parsing or rate limiting.
- Protect the motor with an in-flight `cameraBusy` mutex, `60s` global cooldown, configurable global `DAILY_PING_CAP` (default `120/day UTC`, checked before per-IP limiting), and `2 / 15m` per-IP limit keyed on IPv4 or normalized IPv6 `/64` subnets.
- Always generate unique `pingId`s server-side (enforced by a `UNIQUE` SQLite index) so client input never enters the permanent signed ledger; any client `traceId` stays ephemeral for live SSE correlation only.
- Physically cover the lens and block microphone access system-wide. Provide a tamper-evident actuation log via live SSE `ping_trace`, Ed25519 hash-chained zero-PII receipts (`/r/:pingId`), and optional live Telegram quick-replies.

## Consequences
- Safe public physical actuation with zero PII exposed in receipts or logs.
- Receipts truthfully document software-signed server logs rather than claiming StrongBox hardware attestation.
