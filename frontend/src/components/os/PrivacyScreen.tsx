import {
  ACCEPTABLE_USE_NOTE,
  PRIVACY_CONTROLLER,
  PRIVACY_SECTIONS,
  getConsentStatusMeta,
} from "../../data/privacy";
import { useConsentStore } from "../../stores/useConsentStore";

export function PrivacyScreen() {
  const consent = useConsentStore((s) => s.consent);
  const acceptConsent = useConsentStore((s) => s.acceptConsent);
  const declineConsent = useConsentStore((s) => s.declineConsent);
  const statusMeta = getConsentStatusMeta(consent);

  const declineActive = consent === "declined";
  const acceptActive = consent === "accepted";

  return (
    <div className="os-scroll-hidden h-full w-full space-y-2.5 px-3 py-2.5">
      {/* Live Visitor Consent Status */}
      <section
        aria-label="Current visitor consent status"
        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3"
      >
        <div className="flex items-center justify-between gap-2 font-mono text-[9.5px] uppercase tracking-wider">
          <span className="shrink-0 text-[var(--text-muted)]">Status</span>
          <span
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-1.5 py-0.5 font-semibold ${statusMeta.badgeClass}`}
          >
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusMeta.dotClass}`} />
            <span>{statusMeta.badge}</span>
          </span>
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
          {statusMeta.summary}
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--border-hairline)] pt-3">
          <button
            type="button"
            aria-pressed={declineActive}
            onClick={() => void declineConsent()}
            className={`min-h-[44px] cursor-pointer rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
              declineActive
                ? "border-white/40 bg-white/10 text-[var(--text-primary)]"
                : "border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-primary)] hover:border-white/30"
            }`}
          >
            {declineActive ? "✓ Declined" : "Decline / Withdraw"}
          </button>
          <button
            type="button"
            aria-pressed={acceptActive}
            onClick={() => void acceptConsent()}
            className={`min-h-[44px] cursor-pointer rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
              acceptActive
                ? "border-emerald-500/70 bg-emerald-500/15 text-emerald-300"
                : "border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-primary)] hover:border-emerald-500"
            }`}
          >
            {acceptActive ? "✓ Accepted" : "Accept"}
          </button>
        </div>
      </section>

      {/* GDPR Policy & Data Handling */}
      <section
        aria-label="Privacy policy and data handling"
        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 space-y-2.5"
      >
        <p className="font-mono text-[9.5px] uppercase tracking-wider text-emerald-400">
          Privacy Policy &amp; GDPR Notice
        </p>

        <div className="space-y-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
          {PRIVACY_SECTIONS.map((section) => (
            <p key={section.id}>
              <strong className="text-[var(--text-primary)]">{section.title}: </strong>
              {section.body}
            </p>
          ))}
        </div>

        <div className="space-y-1.5 border-t border-[var(--border-hairline)] pt-2.5 text-[10.5px] leading-relaxed text-[var(--text-muted)]">
          <p>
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
          <p>
            <strong className="text-[var(--text-primary)]">Acceptable Use: </strong>
            {ACCEPTABLE_USE_NOTE}
          </p>
        </div>
      </section>
    </div>
  );
}
