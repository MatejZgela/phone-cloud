import type { ReactNode } from "react";
import { ErrorBoundary } from "@sentry/react";

interface SentryErrorBoundaryProps {
  children: ReactNode;
}

export function SentryErrorBoundary({ children }: SentryErrorBoundaryProps) {
  return (
    <ErrorBoundary
      fallback={({ resetError }) => (
        <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-lg border border-zinc-800 bg-zinc-900/90 p-6 space-y-4">
            <p className="font-mono text-xs uppercase tracking-wider text-rose-400">
              Runtime Fault
            </p>
            <h1 className="text-lg font-semibold tracking-tight">
              The UI hit an unexpected rendering error.
            </h1>
            <p className="text-sm text-zinc-400">
              Telemetry and hardware endpoints on the Mi 9T remain unaffected. Reload or reset the
              view to continue.
            </p>
            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={resetError}
                className="rounded-md bg-zinc-100 px-3.5 py-2 text-xs font-medium text-zinc-950 hover:bg-zinc-200 transition-colors cursor-pointer"
              >
                Retry Render
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-md border border-zinc-700 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Reload Page
              </button>
            </div>
          </div>
        </div>
      )}
    >
      {children}
    </ErrorBoundary>
  );
}
