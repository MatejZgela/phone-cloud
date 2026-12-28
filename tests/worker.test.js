import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FAILOVER_STATUSES,
  createFailoverHandler,
} from "../edge-failover/worker.js";

describe("Cloudflare Edge Failover Worker", () => {
  const env = { FALLBACK_ORIGIN: "https://mirror.example.dev/" };

  it("passes live origin responses through untouched", async () => {
    const handler = createFailoverHandler({
      fetchImpl: async () =>
        new Response("<!doctype html><html><head></head><body>Live Mi 9T</body></html>", {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        }),
    });

    const res = await handler(new Request("https://matejzgela.from.hr/"), env);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-phone-cloud-origin"), "mi9t-pula");
    assert.equal(res.headers.get("x-edge-failover-armed"), "true");
    const body = await res.text();
    assert.match(body, /Live Mi 9T/);
    assert.doesNotMatch(body, /phone-cloud-failover/);
  });

  it("serves mirror HTML with injected failover meta tag and no-store on origin 530", async () => {
    assert.ok(FAILOVER_STATUSES.has(530));
    const seenUrls = [];
    const handler = createFailoverHandler({
      fetchImpl: async (input) => {
        const url = typeof input === "string" ? input : input.url;
        seenUrls.push(url);
        if (url.startsWith("https://matejzgela.from.hr")) {
          return new Response("Origin unreachable", { status: 530 });
        }
        return new Response("<!doctype html><html><head><title>Test</title></head><body>Mirror</body></html>", {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    });

    const res = await handler(new Request("https://matejzgela.from.hr/?ref=linkedin"), env);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-phone-cloud-origin"), "edge-failover");
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.match(res.headers.get("content-security-policy") || "", /default-src 'self'/);
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.match(res.headers.get("strict-transport-security") || "", /max-age=31536000/);
    assert.equal(res.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
    assert.equal(seenUrls[1], "https://mirror.example.dev/?ref=linkedin");
    const html = await res.text();
    assert.match(html, /<meta name="phone-cloud-failover" content="true" \/>/);
    assert.match(html, /Mirror/);
  });

  it("falls back to the mirror PDF when origin throws or times out", async () => {
    const handler = createFailoverHandler({
      fetchImpl: async (input) => {
        const url = typeof input === "string" ? input : input.url;
        if (url.startsWith("https://matejzgela.from.hr")) {
          throw new Error("Origin timeout");
        }
        return new Response("%PDF-1.7 fake", {
          status: 200,
          headers: { "Content-Type": "application/pdf" },
        });
      },
    });

    const res = await handler(
      new Request("https://matejzgela.from.hr/MatejZgela_CV.pdf"),
      env,
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-phone-cloud-origin"), "edge-failover");
    assert.equal(res.headers.get("content-type"), "application/pdf");
    assert.equal(await res.text(), "%PDF-1.7 fake");
  });

  it("proxies /api/telemetry without a timeout signal and returns 503 failover JSON when offline", async () => {
    let passedInit = "not-called";
    const liveHandler = createFailoverHandler({
      fetchImpl: async (_input, init) => {
        passedInit = init;
        return new Response("data: {}\n\n", {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        });
      },
    });

    const liveRes = await liveHandler(
      new Request("https://matejzgela.from.hr/api/telemetry"),
      env,
    );
    assert.equal(liveRes.status, 200);
    assert.equal(passedInit, undefined);

    const offlineHandler = createFailoverHandler({
      fetchImpl: async () => new Response("bad gateway", { status: 502 }),
    });
    const offlineRes = await offlineHandler(
      new Request("https://matejzgela.from.hr/api/telemetry"),
      env,
    );
    assert.equal(offlineRes.status, 503);
    assert.equal(offlineRes.headers.get("x-phone-cloud-origin"), "edge-failover");
    assert.equal(offlineRes.headers.get("cache-control"), "no-store");
    assert.deepEqual(await offlineRes.json(), {
      error: "Mi 9T origin offline — viewing edge failover mirror",
      failover: true,
    });
  });

  it("returns 503 failover JSON for /api/ping-desk and /admin when origin is offline", async () => {
    const handler = createFailoverHandler({
      fetchImpl: async () => {
        throw new Error("Connection refused");
      },
    });

    const pingRes = await handler(
      new Request("https://matejzgela.from.hr/api/ping-desk", { method: "POST" }),
      env,
    );
    assert.equal(pingRes.status, 503);
    assert.equal(pingRes.headers.get("x-phone-cloud-origin"), "edge-failover");
    assert.deepEqual(await pingRes.json(), {
      error: "Mi 9T origin offline — viewing edge failover mirror",
      failover: true,
    });

    const adminRes = await handler(
      new Request("https://matejzgela.from.hr/admin"),
      env,
    );
    assert.equal(adminRes.status, 503);
    assert.equal(adminRes.headers.get("x-phone-cloud-origin"), "edge-failover");
    assert.deepEqual(await adminRes.json(), {
      error: "Admin console unavailable during edge failover",
      failover: true,
    });
  });

  it("supports single-visitor ?failover_drill=1 Chaos Drill with noindex while refusing /admin", async () => {
    const seenUrls = [];
    const handler = createFailoverHandler({
      fetchImpl: async (input) => {
        const url = typeof input === "string" ? input : input.url;
        seenUrls.push(url);
        if (url.startsWith("https://mirror.example.dev")) {
          return new Response(
            "<!doctype html><html><head><title>Mirror</title></head><body>Mirror</body></html>",
            {
              status: 200,
              headers: { "Content-Type": "text/html; charset=utf-8" },
            },
          );
        }
        return new Response("admin live", { status: 200 });
      },
    });

    const drillRes = await handler(
      new Request("https://matejzgela.from.hr/?failover_drill=1&ref=hn"),
      env,
    );
    assert.equal(drillRes.status, 200);
    assert.equal(drillRes.headers.get("x-phone-cloud-origin"), "edge-failover-drill");
    assert.equal(drillRes.headers.get("x-edge-failover-armed"), "true");
    assert.equal(drillRes.headers.get("x-robots-tag"), "noindex, nofollow");
    assert.equal(drillRes.headers.get("cache-control"), "no-store");
    assert.equal(seenUrls[0], "https://mirror.example.dev/?ref=hn");
    const html = await drillRes.text();
    assert.match(html, /<meta name="phone-cloud-failover" content="true" \/>/);
    assert.match(html, /<meta name="phone-cloud-failover-drill" content="true" \/>/);

    // /admin must never be intercepted by ?failover_drill=1
    const adminDrillRes = await handler(
      new Request("https://matejzgela.from.hr/admin?failover_drill=1"),
      env,
    );
    assert.equal(adminDrillRes.status, 200);
    assert.equal(await adminDrillRes.text(), "admin live");
  });

  it("uses extended pingOriginTimeoutMs for /api/ping-desk without aborting early", async () => {
    const handler = createFailoverHandler({
      originTimeoutMs: 20,
      pingOriginTimeoutMs: 300,
      fetchImpl: async (_input, init) => {
        await new Promise((resolve, reject) => {
          const t = setTimeout(resolve, 60);
          init?.signal?.addEventListener("abort", () => {
            clearTimeout(t);
            reject(new Error("aborted"));
          });
        });
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    });

    const res = await handler(
      new Request("https://matejzgela.from.hr/api/ping-desk", { method: "POST" }),
      env,
    );
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
  });

  it("returns 504 timeout JSON instead of failover offline copy on /api/ping-desk TimeoutError", async () => {
    const handler = createFailoverHandler({
      fetchImpl: async () => {
        const err = new Error("The operation timed out");
        err.name = "TimeoutError";
        throw err;
      },
    });

    const res = await handler(
      new Request("https://matejzgela.from.hr/api/ping-desk", { method: "POST" }),
      env,
    );
    assert.equal(res.status, 504);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.deepEqual(await res.json(), {
      error: "Mi 9T actuator response timed out",
      timeout: true,
    });
  });
});
