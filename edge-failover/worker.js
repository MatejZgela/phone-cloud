export const FAILOVER_STATUSES = new Set([
  502, 520, 521, 522, 523, 524, 525, 526, 530,
]);

const FAILOVER_HEADER = "X-Phone-Cloud-Origin";
const FAILOVER_HEADER_VALUE = "edge-failover";
const FAILOVER_DRILL_HEADER_VALUE = "edge-failover-drill";
const ORIGIN_HEADER_VALUE = "mi9t-pula";
const FAILOVER_ARMED_HEADER = "X-Edge-Failover-Armed";
const FAILOVER_META_TAG = '<meta name="phone-cloud-failover" content="true" />';
const FAILOVER_DRILL_META_TAG = '<meta name="phone-cloud-failover-drill" content="true" />';

const FAILOVER_SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://*.ingest.sentry.io https://*.ingest.de.sentry.io https://*.ingest.us.sentry.io; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
};

function cloneWithOriginHeaders(response, originValue, extraHeaders = {}) {
  const outHeaders = new Headers(response.headers);
  outHeaders.set(FAILOVER_HEADER, originValue);
  outHeaders.set(FAILOVER_ARMED_HEADER, "true");
  for (const [key, val] of Object.entries(extraHeaders)) {
    outHeaders.set(key, val);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: outHeaders,
  });
}

function jsonFailoverResponse(message, status = 503) {
  return new Response(
    JSON.stringify({ error: message, failover: true }),
    {
      status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        [FAILOVER_HEADER]: FAILOVER_HEADER_VALUE,
      },
    },
  );
}

function createTimeoutSignal(timeoutMs) {
  if (
    typeof AbortSignal !== "undefined" &&
    typeof AbortSignal.timeout === "function" &&
    Number.isFinite(timeoutMs) &&
    timeoutMs > 0
  ) {
    return AbortSignal.timeout(timeoutMs);
  }
  return undefined;
}

function isAdminPath(pathname) {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

function isHtmlResponse(headers) {
  const contentType = headers.get("content-type") || "";
  return contentType.toLowerCase().includes("text/html");
}

async function injectFailoverMeta(response, headers, extraTags = []) {
  const combinedTags = [FAILOVER_META_TAG, ...extraTags].join("\n  ");
  if (typeof HTMLRewriter === "function") {
    const rewritten = new HTMLRewriter()
      .on("head", {
        element(el) {
          el.append(combinedTags, { html: true });
        },
      })
      .transform(response);
    return new Response(rewritten.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  const html = await response.text();
  const patched = /<\/head>/i.test(html)
    ? html.replace(/<\/head>/i, `  ${combinedTags}\n  </head>`)
    : `${combinedTags}${html}`;
  headers.delete("content-length");
  return new Response(patched, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export function createFailoverHandler({
  fetchImpl = (...args) => globalThis.fetch(...args),
  originTimeoutMs = 4500,
  pingOriginTimeoutMs = 15000,
  cacheImpl = typeof caches !== "undefined" && caches?.default ? caches.default : null,
  snapshotCacheTtlSec = 5,
} = {}) {
  return async function handleRequest(request, env = {}, ctx = undefined) {
    const url = new URL(request.url);
    const { pathname } = url;

    // 1. Live SSE telemetry: proxy with NO timeout so long-lived streams never abort
    if (pathname === "/api/telemetry") {
      try {
        const originRes = await fetchImpl(request);
        if (FAILOVER_STATUSES.has(originRes.status)) {
          return jsonFailoverResponse(
            "Mi 9T origin offline — viewing edge failover mirror",
          );
        }
        return originRes;
      } catch {
        return jsonFailoverResponse(
          "Mi 9T origin offline — viewing edge failover mirror",
        );
      }
    }

    // 1b. 5-second edge micro-cache for /api/telemetry/snapshot to survive HN/viral spikes
    if (pathname === "/api/telemetry/snapshot" && request.method === "GET") {
      const cacheKey = new Request(url.toString(), { method: "GET" });
      if (cacheImpl) {
        try {
          const cached = await cacheImpl.match(cacheKey);
          if (cached) {
            return cloneWithOriginHeaders(cached, ORIGIN_HEADER_VALUE, {
              "X-Phone-Cloud-Cache": "HIT",
            });
          }
        } catch {
          // Ignore cache read failure
        }
      }
      try {
        const signal = createTimeoutSignal(originTimeoutMs);
        const originRes = await fetchImpl(
          request,
          signal ? { signal } : undefined,
        );
        if (FAILOVER_STATUSES.has(originRes.status)) {
          return jsonFailoverResponse(
            "Mi 9T origin offline — viewing edge failover mirror",
          );
        }
        const outHeaders = new Headers(originRes.headers);
        outHeaders.set(FAILOVER_HEADER, ORIGIN_HEADER_VALUE);
        outHeaders.set(FAILOVER_ARMED_HEADER, "true");
        outHeaders.set("X-Phone-Cloud-Cache", "MISS");
        if (originRes.ok) {
          outHeaders.set("Cache-Control", `public, max-age=${snapshotCacheTtlSec}`);
          const responseToReturn = new Response(originRes.body, {
            status: originRes.status,
            statusText: originRes.statusText,
            headers: outHeaders,
          });
          if (cacheImpl) {
            const putPromise = cacheImpl
              .put(cacheKey, responseToReturn.clone())
              .catch(() => undefined);
            if (ctx && typeof ctx.waitUntil === "function") {
              ctx.waitUntil(putPromise);
            } else {
              await putPromise;
            }
          }
          return responseToReturn;
        }
        return new Response(originRes.body, {
          status: originRes.status,
          statusText: originRes.statusText,
          headers: outHeaders,
        });
      } catch {
        return jsonFailoverResponse(
          "Mi 9T origin offline — viewing edge failover mirror",
        );
      }
    }

    // 2. Other API endpoints: generous timeout for physical actuation, short timeout for reads
    if (pathname.startsWith("/api/")) {
      try {
        const timeoutMs =
          pathname === "/api/ping-desk" ? pingOriginTimeoutMs : originTimeoutMs;
        const signal = createTimeoutSignal(timeoutMs);
        const originRes = await fetchImpl(
          request,
          signal ? { signal } : undefined,
        );
        if (FAILOVER_STATUSES.has(originRes.status)) {
          return jsonFailoverResponse(
            "Mi 9T origin offline — viewing edge failover mirror",
          );
        }
        if (pathname === "/api/ping-status" || pathname === "/api/xray") {
          return cloneWithOriginHeaders(originRes, ORIGIN_HEADER_VALUE);
        }
        return originRes;
      } catch (err) {
        if (pathname === "/api/ping-desk" && err?.name === "TimeoutError") {
          return new Response(
            JSON.stringify({
              error: "Mi 9T actuator response timed out",
              timeout: true,
            }),
            {
              status: 504,
              headers: {
                "Content-Type": "application/json; charset=utf-8",
                "Cache-Control": "no-store",
              },
            },
          );
        }
        return jsonFailoverResponse(
          "Mi 9T origin offline — viewing edge failover mirror",
        );
      }
    }

    // 3. Admin console: never serve from the static mirror
    if (isAdminPath(pathname)) {
      try {
        const signal = createTimeoutSignal(originTimeoutMs);
        const originRes = await fetchImpl(
          request,
          signal ? { signal } : undefined,
        );
        if (FAILOVER_STATUSES.has(originRes.status)) {
          return jsonFailoverResponse(
            "Admin console unavailable during edge failover",
          );
        }
        return originRes;
      } catch {
        return jsonFailoverResponse(
          "Admin console unavailable during edge failover",
        );
      }
    }

    // 4. Single-visitor Chaos Drill (?failover_drill=1) — never touches origin or /admin
    const isDrill =
      url.searchParams.get("failover_drill") === "1" &&
      (request.method === "GET" || request.method === "HEAD") &&
      !isAdminPath(pathname) &&
      !pathname.startsWith("/api/");

    let originRes;
    if (!isDrill) {
      // 5. Document and static asset routes: try live Mi 9T origin first
      try {
        const signal = createTimeoutSignal(originTimeoutMs);
        originRes = await fetchImpl(request, signal ? { signal } : undefined);
        if (!FAILOVER_STATUSES.has(originRes.status)) {
          return cloneWithOriginHeaders(originRes, ORIGIN_HEADER_VALUE);
        }
      } catch {
        // Origin unreachable or timed out; fall through to static mirror
      }
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return jsonFailoverResponse(
        "Mi 9T origin offline — viewing edge failover mirror",
      );
    }

    const fallbackOrigin = String(env.FALLBACK_ORIGIN || "")
      .trim()
      .replace(/\/+$/, "");
    if (!fallbackOrigin) {
      return jsonFailoverResponse(
        "Mi 9T origin offline and FALLBACK_ORIGIN is not configured",
      );
    }

    const mirrorParams = new URLSearchParams(url.searchParams);
    mirrorParams.delete("failover_drill");
    const mirrorQuery = mirrorParams.toString();
    const mirrorUrl = `${fallbackOrigin}${pathname}${mirrorQuery ? `?${mirrorQuery}` : ""}`;
    let mirrorRes;
    try {
      mirrorRes = await fetchImpl(mirrorUrl, {
        method: request.method,
        headers: {
          Accept: request.headers.get("accept") || "*/*",
        },
      });
    } catch {
      return jsonFailoverResponse(
        "Mi 9T origin and edge failover mirror are both temporarily unreachable",
      );
    }

    const outHeaders = new Headers(mirrorRes.headers);
    outHeaders.set(
      FAILOVER_HEADER,
      isDrill ? FAILOVER_DRILL_HEADER_VALUE : FAILOVER_HEADER_VALUE,
    );
    outHeaders.set(FAILOVER_ARMED_HEADER, "true");
    for (const [headerName, headerValue] of Object.entries(FAILOVER_SECURITY_HEADERS)) {
      if (!outHeaders.has(headerName)) {
        outHeaders.set(headerName, headerValue);
      }
    }
    if (isDrill) {
      outHeaders.set("X-Robots-Tag", "noindex, nofollow");
    }

    if (isHtmlResponse(outHeaders)) {
      outHeaders.set("Cache-Control", "no-store");
      if (request.method === "HEAD") {
        return new Response(null, {
          status: mirrorRes.status,
          statusText: mirrorRes.statusText,
          headers: outHeaders,
        });
      }
      return injectFailoverMeta(
        mirrorRes,
        outHeaders,
        isDrill ? [FAILOVER_DRILL_META_TAG] : [],
      );
    }

    return new Response(mirrorRes.body, {
      status: mirrorRes.status,
      statusText: mirrorRes.statusText,
      headers: outHeaders,
    });
  };
}

export default {
  fetch: createFailoverHandler(),
};
