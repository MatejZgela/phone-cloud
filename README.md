# Phone Cloud — Bare-Metal Portfolio (`matejzgela.from.hr`)

Live portfolio and hardware telemetry lab for **Matej Žgela** (Senior Frontend & Full-Stack Software Engineer, Pula, Croatia), served over HTTPS from an unrooted 2019 Xiaomi Mi 9T behind a Cloudflare Zero Trust Tunnel.

- **Live site:** https://matejzgela.from.hr/
- **LLM summary:** https://matejzgela.from.hr/llms.txt
- **Edge failover Worker:** [`edge-failover/README.md`](./edge-failover/README.md)

## Architecture

```text
Browser / Recruiter
        │ HTTPS (zero open router ports)
        ▼
Cloudflare Zero Trust Tunnel (--protocol http2)
        │ unbuffered SSE + geo headers + CF-Connecting-IP
        ▼
Xiaomi Mi 9T (Android 17 custom ROM · Termux · runit)
        ├── Express + Node 22 (127.0.0.1:3000, --import ./instrument.js)
        │     ├── ./public (built React 19 + TS + Vite SPA, <200 KB gz JS)
        │     ├── GET /api/telemetry (shared 2.5s SSE broadcaster)
        │     ├── POST /api/ping-desk (cooldown -> rate limit -> am intent)
        │     ├── POST /api/consent & POST /api/event (opt-in Tier 2)
        │     └── /admin + /api/admin/* (Bearer ADMIN_TOKEN)
        ├── node:sqlite (pings.db, WAL mode)
        ├── Android ActivityManager intent (pop-up front camera)
        └── Telegram Bots (#1 desk ping alerts/replies · #2 daily digest)
```

## Security & Privacy Model

- **Loopback-only ingress:** Express binds strictly to `127.0.0.1:${PORT || 3000}` behind Cloudflare Tunnel. Trusting `CF-Connecting-IP` is safe solely because nothing else can reach the server socket.
- **No-shell hardware actuator:** `POST /api/ping-desk` invokes `execFile("am", ...)` with fixed arguments (no shell interpolation). A global cooldown mutex (`CAMERA_COOLDOWN_MS`, default `60000ms`) runs *before* the per-IP rate limiter (`2 req / 15 min`) so cooldown rejections never burn a visitor's quota.
- **Honest trace semantics:** `MOTOR_UP` and `HOME_RETURN` reflect server-side OS intent execution timing (not physical Hall-effect sensor feedback). The front optical lens is physically covered and the system mic is blocked OS-wide.
- **Error hygiene & security headers:** `POST /api/ping-desk` logs failures server-side and to Sentry while returning a generic `500` message. Express emits baseline security headers (`CSP`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `COOP`, and `HSTS` over HTTPS).
- **Two-tier privacy-minimized analytics:**
  - *Tier 1 (cookieless):* Logs Cloudflare geo headers, referrer/UTM tags, device class, and a daily-salted SHA-256 pseudonymous hash (`visits`). Previous UTC-day salts are discarded at midnight rollover and on prune.
  - *Tier 2 (strictly opt-in):* `pc_vid` cookie, `/api/event` beacons, and masked Sentry Session Replay stay gated until the visitor clicks Accept.
  - *Retention:* `visits` and `events` older than `ANALYTICS_RETENTION_DAYS` (default `90`) are deleted, and visitor-entered `pings` text fields (`sender`, `note`, `ack_reply`) are scrubbed while preserving the anonymous ping counter.

## Constraints & Invariants

- **Process supervision:** Uses `termux-services` (`runit`), not PM2 (PM2 crash-loops on Android 17 `/proc/uptime` restrictions).
- **Pure-JS Termux ARM64 dependencies:** Root `package.json` uses only pure-JS packages plus built-in `node:sqlite` and `node:crypto` (no native C++ addons).
- **Bandwidth budget:** Initial JS bundle enforced under **200 KB gzipped** via CI (`.github/workflows/ci.yml`).
- **Battery longevity:** Device charging is capped at 80% with live `batteryTempC` exposed over SSE.

## Local Development & Verification

Copy `.env.example` to `.env` before running the server locally (do not commit `.env` or `pings.db`).

```bash
# Backend checks & tests (repo root)
npm ci
npm run check
npm test

# Frontend checks, tests, and production build
cd frontend
npm ci
npx tsc -b --noEmit
npm run lint
npm test
npm run build
```

Production serves compiled static assets from the repo root `./public/` directory (copy `frontend/dist/*` into `./public/` on deploy; `./public/` is gitignored). Note that `frontend/public/MatejZgela_CV.pdf` is currently gitignored until a replacement public CV PDF is added.

## Optional Edge Failover

`edge-failover/` contains a tested Cloudflare Worker (`worker.js` + `tests/worker.test.js`) designed to serve a static snapshot of `frontend/dist/` when the home Mi 9T origin is unreachable while passing `/api/telemetry` SSE through with no timeout and never mirroring `/admin`. See [`edge-failover/README.md`](./edge-failover/README.md) for deployment setup.
