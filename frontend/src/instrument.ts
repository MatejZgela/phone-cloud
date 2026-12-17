import {
  browserTracingIntegration,
  captureException,
  init,
} from "@sentry/react";

export const CONSENT_STORAGE_KEY = "pc_analytics_consent";

let sentryEnabled = false;

export function hasAnalyticsConsent(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(CONSENT_STORAGE_KEY) === "accepted";
  } catch {
    return false;
  }
}

export function isSentryEnabled(): boolean {
  return sentryEnabled;
}

export function captureUnexpectedError(
  error: unknown,
  context?: Record<string, string | number | boolean>,
): void {
  if (!sentryEnabled) return;

  const normalized =
    error instanceof Error
      ? error
      : new Error(typeof error === "string" ? error : "Unexpected error");

  captureException(normalized, context ? { extra: context } : undefined);
}

const dsn = import.meta.env.VITE_SENTRY_DSN?.trim();

if (dsn) {
  init({
    dsn,
    environment: import.meta.env.MODE,
    release: import.meta.env.VITE_APP_RELEASE?.trim() || "phone-cloud@1.0.0",
    integrations: [browserTracingIntegration()],
    tracesSampleRate: import.meta.env.DEV ? 1.0 : 0.1,
    tracePropagationTargets: ["localhost", /^\//],
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
  });
  sentryEnabled = true;
}
