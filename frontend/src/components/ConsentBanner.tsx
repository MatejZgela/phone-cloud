import { useConsentStore } from "../stores/useConsentStore";
import { ShieldLockIcon } from "./Icons";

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
      className="pointer-events-auto os-notif-enter rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)]/96 p-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.65)] backdrop-blur-md"
    >
      <div className="flex items-center justify-between gap-2 font-mono text-[9.5px] uppercase tracking-wider">
        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
          <ShieldLockIcon className="h-3 w-3 shrink-0" />
          <span>Privacy &amp; Analytics</span>
        </span>
        <span className="text-[var(--text-muted)]">now</span>
      </div>

      <p className="mt-1 text-[10.5px] leading-snug text-[var(--text-secondary)]">
        Cookieless counts run without raw IPs. Optional cookies, interaction metrics, and Sentry
        Replay stay off unless you accept (90d TTL).{" "}
        <button
          type="button"
          onClick={openPrivacyModal}
          className="cursor-pointer font-medium text-[var(--text-primary)] underline underline-offset-2 hover:text-emerald-400"
        >
          Privacy Policy
        </button>
      </p>

      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => void declineConsent()}
          className="min-h-[38px] cursor-pointer rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1.5 font-mono text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:border-white/30"
        >
          Decline
        </button>
        <button
          type="button"
          onClick={() => void acceptConsent()}
          className="min-h-[38px] cursor-pointer rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1.5 font-mono text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:border-emerald-500"
        >
          Accept
        </button>
      </div>
    </div>
  );
}
