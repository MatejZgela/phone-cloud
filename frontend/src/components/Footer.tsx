import { PROFILE } from "../data/profile";
import { trackEvent } from "../lib/analytics";
import { useConsentStore } from "../stores/useConsentStore";

export function Footer() {
  const openPrivacyModal = useConsentStore((s) => s.openPrivacyModal);

  return (
    <footer className="py-8">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-[var(--text-muted)] sm:px-6">
        <p className="font-mono">
          Served from a 2019 Xiaomi Mi 9T in {PROFILE.location} · React 19 + Node 22 + SQLite
        </p>

        <div className="flex flex-wrap items-center gap-4">
          <a
            href={PROFILE.cvPath}
            download={PROFILE.cvDownloadName}
            onClick={() => trackEvent("cv_download", "footer")}
            className="hover:text-[var(--text-primary)] transition-colors"
          >
            CV (PDF)
          </a>
          {PROFILE.links.map((link) => (
            <a
              key={link.id}
              href={link.href}
              target={link.external ? "_blank" : undefined}
              rel={link.external ? "noreferrer" : undefined}
              onClick={() => trackEvent("external_link", `${link.id}_footer`)}
              className="hover:text-[var(--text-primary)] transition-colors"
            >
              {link.label}
            </a>
          ))}
          <button
            type="button"
            onClick={openPrivacyModal}
            className="hover:text-[var(--text-primary)] transition-colors underline underline-offset-2 cursor-pointer"
          >
            Privacy / Cookie settings
          </button>
        </div>
      </div>
    </footer>
  );
}
