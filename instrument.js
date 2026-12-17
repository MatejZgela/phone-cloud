import "dotenv/config";
import * as Sentry from "@sentry/node";

const dsn = process.env.SENTRY_DSN?.trim();

if (dsn) {
  const environment =
    process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || "production";
  const defaultTraceRate = environment === "development" ? 1.0 : 0.1;
  const tracesSampleRate =
    process.env.SENTRY_TRACES_SAMPLE_RATE !== undefined
      ? Number(process.env.SENTRY_TRACES_SAMPLE_RATE)
      : defaultTraceRate;

  Sentry.init({
    dsn,
    environment,
    release: process.env.SENTRY_RELEASE || "phone-cloud@1.0.0",
    tracesSampleRate,
    sendDefaultPii: false,
  });
}
