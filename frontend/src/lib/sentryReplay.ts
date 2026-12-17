import { hasAnalyticsConsent, isSentryEnabled } from "../instrument";

interface ReplayHandle {
  start: () => void;
  stop: () => Promise<void>;
  _replay?: {
    stop?: (options?: { forceFlush?: boolean }) => Promise<void>;
  };
}

let replayInstance: ReplayHandle | null = null;
let integrationRegistered = false;

export async function enableSentryReplay(): Promise<void> {
  if (!isSentryEnabled() || !hasAnalyticsConsent()) return;

  const { addIntegration, replayIntegration } = await import("@sentry/react");
  if (!replayInstance) {
    replayInstance = replayIntegration({
      maskAllText: true,
      blockAllMedia: true,
      beforeAddRecordingEvent: (event) => (hasAnalyticsConsent() ? event : null),
      beforeErrorSampling: () => hasAnalyticsConsent(),
    }) as unknown as ReplayHandle;
  }

  if (!integrationRegistered) {
    addIntegration(replayInstance as unknown as Parameters<typeof addIntegration>[0]);
    integrationRegistered = true;
  }

  replayInstance.start();
}

export async function disableSentryReplay(): Promise<void> {
  if (!replayInstance) return;
  if (replayInstance._replay?.stop) {
    await replayInstance._replay.stop({ forceFlush: false });
  } else {
    await replayInstance.stop();
  }
}
