import { useEffect } from "react";
import {
  ACCEPTABLE_USE_NOTE,
  PRIVACY_CONTROLLER,
  PRIVACY_SECTIONS,
  getConsentStatusMeta,
} from "../data/privacy";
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

  const statusMeta = getConsentStatusMeta(consent);
  const declineActive = consent === "declined";
  const acceptActive = consent === "accepted";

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
        className="flex max-h-[85dvh] w-full max-w-lg flex-col rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6 shadow-xl"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-emerald-500">
              GDPR &amp; Data Handling
            </p>
            <h2
              id="privacy-modal-title"
              className="mt-0.5 text-base font-semibold text-[var(--text-primary)]"
            >
              Privacy Policy &amp; Cookie Settings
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

        <div className="os-scroll-hidden my-4 space-y-3 pr-1 text-xs leading-relaxed text-[var(--text-secondary)]">
          <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3">
            <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
              <span className="shrink-0 text-[var(--text-muted)]">Status</span>
              <span
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-1.5 py-0.5 font-semibold ${statusMeta.badgeClass}`}
              >
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusMeta.dotClass}`} />
                <span>{statusMeta.badge}</span>
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{statusMeta.summary}</p>
          </div>

          {PRIVACY_SECTIONS.map((section) => (
            <p key={section.id}>
              <strong className="text-[var(--text-primary)]">{section.title}: </strong>
              {section.body}
            </p>
          ))}

          <p className="border-t border-[var(--border-hairline)] pt-2.5 text-[11px] text-[var(--text-muted)]">
            <strong className="text-[var(--text-primary)]">Controller &amp; Rights: </strong>
            {PRIVACY_CONTROLLER.name} ({PRIVACY_CONTROLLER.location}) ·{" "}
            <a
              href={`mailto:${PRIVACY_CONTROLLER.email}`}
              className="font-mono text-[var(--text-secondary)] underline decoration-[var(--border-hairline)] underline-offset-2 hover:text-emerald-400"
            >
              {PRIVACY_CONTROLLER.email}
            </a>
            . Request access, erasure, or lodge a complaint with{" "}
            <a
              href={PRIVACY_CONTROLLER.authorityUrl}
              target="_blank"
              rel="noreferrer"
              className="text-[var(--text-secondary)] underline decoration-[var(--border-hairline)] underline-offset-2 hover:text-emerald-400"
            >
              {PRIVACY_CONTROLLER.authorityName}
            </a>
            .
          </p>

          <p className="text-[11px] text-[var(--text-muted)]">
            <strong className="text-[var(--text-primary)]">Acceptable Use: </strong>
            {ACCEPTABLE_USE_NOTE}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
          <button
            type="button"
            aria-pressed={declineActive}
            onClick={() => void declineConsent()}
            className={`rounded-md border px-3.5 py-2 text-xs font-medium cursor-pointer transition-colors ${
              declineActive
                ? "border-white/40 bg-white/10 text-[var(--text-primary)]"
                : "border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-primary)] hover:border-[var(--text-muted)]"
            }`}
          >
            {declineActive ? "✓ Declined" : "Decline / Withdraw"}
          </button>
          <button
            type="button"
            aria-pressed={acceptActive}
            onClick={() => void acceptConsent()}
            className={`rounded-md border px-3.5 py-2 text-xs font-medium cursor-pointer transition-colors ${
              acceptActive
                ? "border-emerald-500/70 bg-emerald-500/15 text-emerald-300"
                : "border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-primary)] hover:border-emerald-500"
            }`}
          >
            {acceptActive ? "✓ Accepted" : "Accept"}
          </button>
        </div>
      </div>
    </div>
  );
}
