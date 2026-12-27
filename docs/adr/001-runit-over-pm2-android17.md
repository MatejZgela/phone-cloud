# ADR 001: Process Supervision with `runit` Over PM2 on Android 17

- **Status:** Accepted
- **Date:** 2026

## Context
Phone Cloud runs Node 22+ (`portfolio-api`) and `cloudflared` (`cf-tunnel`) 24/7 on an **unrooted** 2019 Xiaomi Mi 9T running Android 17 custom Pixel ROM via Termux.

## Options Rejected
1. **PM2:** Crash-loops on Android 17 because unrooted processes hit `/proc/uptime` SELinux restrictions while PM2 attempts process telemetry polling.
2. **Manual `nohup` / tmux:** Does not survive unexpected process exits, boot restarts, or structured log rotation cleanly.

## Decision
Use `termux-services` (`runit`) for both `portfolio-api` and `cf-tunnel`, launching the backend with `exec node --import ./instrument.js server.js` so `@sentry/node` instruments Express before ESM static imports hoist. Auto-start `runsvdir` from `~/.termux/boot/start-server.sh` with `termux-wake-lock`.

## Consequences
- Zero crash-loops on unrooted Android 17 with deterministic restart & log rotation.
- Non-interactive SSH commands lack `SVDIR`, so deploys pass full service paths (`sv restart /data/data/com.termux/files/usr/var/service/portfolio-api`).
