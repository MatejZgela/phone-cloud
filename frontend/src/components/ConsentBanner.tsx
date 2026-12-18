import { useConsentStore } from "../stores/useConsentStore";

export function ConsentBanner() {
  const consent = useConsentStore((s) => s.consent);
  const acceptConsent = useConsentStore((s) => s.acceptConsent);
  const declineConsent = useConsentStore((s) => s.declineConsent);
  const openPrivacyModal = useConsentStore((s) => s.openPrivacyModal);

  if (consent !== "undecided") return null;

  return (
    <div
      role="region"
      aria-label="Privacy and analytics preferences"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-3xl rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)]/95 shadow-2xl backdrop-blur-md"
    >
      <div className="flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
          <p className="font-semibold text-[var(--text-primary)]">
            Privacy &amp; Self-Hosted Analytics
          </p>
          <p className="text-[var(--text-muted)]">
            Anonymous page counts run without cookies or raw IP storage. Optional cookies,
            interaction metrics, and Sentry Session Replay are strictly opt-in (90d Mi 9T TTL).{" "}
            <button
              type="button"
              onClick={openPrivacyModal}
              className="cursor-pointer text-[var(--text-primary)] underline underline-offset-2 hover:text-emerald-400"
            >
              Privacy Policy
            </button>
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => void declineConsent()}
            className="min-h-[38px] cursor-pointer rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-white/30"
          >
            Decline
          </button>
          <button
            type="button"
            onClick={() => void acceptConsent()}
            className="min-h-[38px] cursor-pointer rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-emerald-500"
          >
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}
