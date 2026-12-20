export const FAILOVER_STATUSES = new Set([
  502, 520, 521, 522, 523, 524, 525, 526, 530,
]);

const FAILOVER_HEADER = "X-Phone-Cloud-Origin";
const FAILOVER_HEADER_VALUE = "edge-failover";
const FAILOVER_META_TAG = '<meta name="phone-cloud-failover" content="true" />';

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

async function injectFailoverMeta(response, headers) {
  if (typeof HTMLRewriter === "function") {
    const rewritten = new HTMLRewriter()
      .on("head", {
        element(el) {
          el.append(FAILOVER_META_TAG, { html: true });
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
    ? html.replace(/<\/head>/i, `  ${FAILOVER_META_TAG}\n  </head>`)
    : `${FAILOVER_META_TAG}${html}`;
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
} = {}) {
  return async function handleRequest(request, env = {}) {
    const url = new URL(request.url);
    const { pathname, search } = url;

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

    // 2. Other API endpoints: short timeout, structured 503 failover JSON when offline
    if (pathname.startsWith("/api/")) {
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
        return originRes;
      } catch {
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

    // 4. Document and static asset routes: try live Mi 9T origin first
    let originRes;
    try {
      const signal = createTimeoutSignal(originTimeoutMs);
      originRes = await fetchImpl(request, signal ? { signal } : undefined);
      if (!FAILOVER_STATUSES.has(originRes.status)) {
        return originRes;
      }
    } catch {
      // Origin unreachable or timed out; fall through to static mirror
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

    const mirrorUrl = `${fallbackOrigin}${pathname}${search}`;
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
    outHeaders.set(FAILOVER_HEADER, FAILOVER_HEADER_VALUE);

    if (isHtmlResponse(outHeaders)) {
      outHeaders.set("Cache-Control", "no-store");
      if (request.method === "HEAD") {
        return new Response(null, {
          status: mirrorRes.status,
          statusText: mirrorRes.statusText,
          headers: outHeaders,
        });
      }
      return injectFailoverMeta(mirrorRes, outHeaders);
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
