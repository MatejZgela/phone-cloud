# Cloudflare Edge Failover Worker

Keeps `matejzgela.from.hr` and `MatejZgela_CV.pdf` reachable when the live Xiaomi Mi 9T origin in Pula (or residential fiber) is offline.

- When the Mi 9T responds normally, traffic passes straight through (including unbuffered `/api/telemetry` SSE with **no timeout**).
- When the origin times out (`>4.5s`), throws, or returns a Cloudflare origin error (`502`, `520`–`526`, `530`), the Worker serves the static `frontend/dist` snapshot from `FALLBACK_ORIGIN`, sets `X-Phone-Cloud-Origin: edge-failover`, and injects `<meta name="phone-cloud-failover" content="true" />` so the React UI calmly enters read-only failover mode.
- `/api/*` endpoints return structured `503` failover JSON, and `/admin` is **never** served from the static mirror.

## Deployment Steps

1. **Publish the static snapshot**
   Deploy `frontend/dist/` (including `MatejZgela_CV.pdf`, `llms.txt`, `robots.txt`, `sitemap.xml`) to a free Cloudflare Pages project (e.g. `https://phone-cloud-mirror.pages.dev`) or GitHub Pages mirror.

2. **Set `FALLBACK_ORIGIN`**
   Update `FALLBACK_ORIGIN` in [`wrangler.toml`](./wrangler.toml) (or as a Worker environment variable in the Cloudflare Dashboard) to match your mirror URL with no trailing slash.

3. **Deploy the Worker**
   Run `npx wrangler deploy` from `edge-failover/`, or paste `worker.js` into a new Worker in the Cloudflare Dashboard (**Workers & Pages → Create Worker**).

4. **Attach the route & verify**
   Bind the Worker route to `matejzgela.from.hr/*` on your Cloudflare zone, then verify live traffic has no `X-Phone-Cloud-Origin: edge-failover` header and SSE still streams every `2500ms`. (Optionally re-upload `frontend/dist` to the mirror whenever you deploy portfolio updates.)
