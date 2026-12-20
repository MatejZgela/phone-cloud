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
    assert.equal(res.headers.get("x-phone-cloud-origin"), null);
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
});
