import { useEffect } from "react";
import { useConsentStore } from "../stores/useConsentStore";

export function PrivacyModal() {
  const isOpen = useConsentStore((s) => s.privacyModalOpen);
  const consent = useConsentStore((s) => s.consent);
  const acceptConsent = useConsentStore((s) => s.acceptConsent);
  const declineConsent = useConsentStore((s) => s.declineConsent);
  const closePrivacyModal = useConsentStore((s) => s.closePrivacyModal);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closePrivacyModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, closePrivacyModal]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={closePrivacyModal}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="privacy-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6 shadow-xl space-y-4"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-emerald-500">
              GDPR &amp; Data Handling
            </p>
            <h2
              id="privacy-modal-title"
              className="mt-0.5 text-base font-semibold text-[var(--text-primary)]"
            >
              Privacy &amp; Cookie Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={closePrivacyModal}
            aria-label="Close privacy settings"
            className="rounded border border-[var(--border-hairline)] px-2 py-1 font-mono text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            ESC
          </button>
        </div>

        <div className="space-y-3 text-xs leading-relaxed text-[var(--text-secondary)]">
          <p>
            <strong className="text-[var(--text-primary)]">
              Tier 1 (Always-on, cookieless):
            </strong>{" "}
            Main page loads log aggregate country/city headers from Cloudflare, referrer/UTM tags,
            device type, and a daily-salted SHA-256 hash directly into SQLite on the Mi 9T. Raw IP
            addresses are never stored.
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">
              Tier 2 (Strictly opt-in):
            </strong>{" "}
            Only if you click <strong>Accept</strong>, the server issues a first-party{" "}
            <code className="font-mono">pc_vid</code> cookie (HttpOnly, SameSite=Lax), enables
            masked Sentry Session Replay, and records interaction beacons (CV downloads, project
            clicks, external links, and scroll milestones).
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">Retention &amp; Withdrawal:</strong>{" "}
            All analytics records older than <strong>90 days</strong> are automatically deleted. You
            can withdraw consent anytime below—this clears the cookie and immediately stops
            Session Replay.
          </p>
          <p className="font-mono text-[11px] text-[var(--text-muted)]">
            Current preference:{" "}
            <span className="text-[var(--text-primary)]">{consent}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
          <button
            type="button"
            onClick={() => void declineConsent()}
            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--text-muted)] cursor-pointer"
          >
            Decline / Withdraw
          </button>
          <button
            type="button"
            onClick={() => void acceptConsent()}
            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-emerald-500 cursor-pointer"
          >
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}
