import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { sentryVitePlugin } from "@sentry/vite-plugin";

interface ProxyResLike {
  headers: Record<string, string | string[] | undefined>;
}

interface ProxyServerLike {
  on?: (event: "proxyRes", listener: (proxyRes: ProxyResLike) => void) => void;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const authToken = env.SENTRY_AUTH_TOKEN?.trim() || "";
  const org = env.SENTRY_ORG?.trim() || "";
  const project = env.SENTRY_PROJECT?.trim() || "";
  const uploadSourceMaps = Boolean(
    authToken && org && project && env.SENTRY_SKIP_UPLOAD !== "1",
  );

  return {
    plugins: [
      react(),
      tailwindcss(),
      ...(uploadSourceMaps
        ? [
            sentryVitePlugin({
              org,
              project,
              authToken,
              release: {
                name: env.VITE_APP_RELEASE?.trim() || "phone-cloud@1.0.0",
              },
              sourcemaps: {
                filesToDeleteAfterUpload: ["./dist/**/*.map"],
              },
            }),
          ]
        : []),
    ],
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        "/api": {
          target: "http://127.0.0.1:3000",
          changeOrigin: true,
          timeout: 0,
          proxyTimeout: 0,
          configure: (proxy) => {
            const emitter = proxy as unknown as ProxyServerLike;
            emitter.on?.("proxyRes", (proxyRes) => {
              const contentType = proxyRes.headers["content-type"];
              if (typeof contentType === "string" && contentType.includes("text/event-stream")) {
                proxyRes.headers["cache-control"] = "no-cache, no-transform";
                proxyRes.headers["x-accel-buffering"] = "no";
              }
            });
          },
        },
      },
    },
    build: {
      sourcemap: uploadSourceMaps ? "hidden" : false,
    },
  };
});
