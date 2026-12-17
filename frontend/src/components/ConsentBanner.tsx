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
      className="fixed inset-x-0 bottom-0 z-50 border-t border-[var(--border-hairline)] bg-[var(--bg-card)]/95 backdrop-blur-sm"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1 text-xs leading-relaxed text-[var(--text-secondary)]">
          <p className="font-medium text-[var(--text-primary)]">
            Privacy &amp; Self-Hosted Analytics
          </p>
          <p className="text-[var(--text-muted)]">
            Anonymous page counts run without cookies or raw IP storage. Optional analytics
            cookies, interaction metrics, and Sentry Session Replay are strictly opt-in (90-day
            retention on the Mi 9T).{" "}
            <button
              type="button"
              onClick={openPrivacyModal}
              className="underline underline-offset-2 text-[var(--text-primary)] hover:text-emerald-500 cursor-pointer"
            >
              Privacy Policy
            </button>
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => void declineConsent()}
            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--text-muted)] cursor-pointer"
          >
            Decline
          </button>
          <button
            type="button"
            onClick={() => void acceptConsent()}
            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-emerald-500 cursor-pointer"
          >
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}
