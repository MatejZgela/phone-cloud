# Cloudflare Edge Failover Worker

Keeps `matejzgela.from.hr` and `MatejZgela_CV.pdf` reachable when the live Xiaomi Mi 9T origin in Pula (or residential fiber) is offline.

- When the Mi 9T responds normally, traffic passes straight through (including unbuffered `/api/telemetry` SSE with **no timeout**), tagged with `X-Edge-Failover-Armed: true`.
- `GET /api/telemetry/snapshot` is fronted by a **5-second edge micro-cache** to absorb traffic spikes without saturating residential uplink.
- When the origin times out (`>4.5s`), throws, or returns a Cloudflare origin error (`502`, `520`–`526`, `530`), the Worker serves the static `frontend/dist` snapshot from `FALLBACK_ORIGIN`, sets `X-Phone-Cloud-Origin: edge-failover`, applies matching browser security headers (`frontend/public/_headers` plus `FAILOVER_SECURITY_HEADERS` fallback in `worker.js`), and injects `<meta name="phone-cloud-failover" content="true" />` so the React UI calmly enters read-only failover mode.
- Visiting any non-admin page with `?failover_drill=1` runs a tab-scoped **Chaos Drill** (`X-Phone-Cloud-Origin: edge-failover-drill`, `X-Robots-Tag: noindex, nofollow`) without touching the live origin.
- `/api/*` endpoints return structured `503` failover JSON (or `504` on `/api/ping-desk` timeout), and `/admin` is **never** served from the static mirror.

## Automated & Manual Deployment

On every push to `master`/`main` (or manual `workflow_dispatch`), `.github/workflows/deploy.yml` automatically deploys `frontend/dist/` (including `MatejZgela_CV.pdf`, `_headers`, `llms.txt`, `robots.txt`, and `sitemap.xml`) to Cloudflare Pages (`phone-cloud-mirror`), deploys `worker.js`, and runs post-deploy probes checking `X-Edge-Failover-Armed: true` and matching origin vs. mirror `MatejZgela_CV.pdf` SHA-256 checksums.

Manual reference steps:

1. **Publish the static snapshot**
   Deploy `frontend/dist/` (including `MatejZgela_CV.pdf`, `_headers`, `llms.txt`, `robots.txt`, `sitemap.xml`) to a Cloudflare Pages project (e.g. `https://phone-cloud-mirror.pages.dev`).

2. **Set `FALLBACK_ORIGIN`**
   Update `FALLBACK_ORIGIN` in [`wrangler.toml`](./wrangler.toml) (or as a Worker environment variable in the Cloudflare Dashboard) to match your mirror URL with no trailing slash.

3. **Deploy the Worker**
   Run `npx wrangler deploy` from `edge-failover/`, or paste `worker.js` into a new Worker in the Cloudflare Dashboard (**Workers & Pages → Create Worker**).

4. **Attach the route & verify**
   Bind the Worker route to `matejzgela.from.hr/*` on your Cloudflare zone, then verify live traffic returns `X-Edge-Failover-Armed: true` with `X-Phone-Cloud-Origin: mi9t-pula` and SSE still streams every `2500ms`.
