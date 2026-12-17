import { create } from "zustand";
import { CONSENT_STORAGE_KEY } from "../instrument";
import { disableSentryReplay, enableSentryReplay } from "../lib/sentryReplay";

export type ConsentStatus = "undecided" | "accepted" | "declined";

function readInitialConsent(): ConsentStatus {
  if (typeof window === "undefined") return "undecided";
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (raw === "accepted" || raw === "declined") return raw;
    return "undecided";
  } catch {
    return "undecided";
  }
}

function writeConsent(status: ConsentStatus): void {
  if (typeof window === "undefined") return;
  try {
    if (status === "undecided") {
      window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    } else {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, status);
    }
  } catch {
    // Ignore storage errors in restricted browsing contexts
  }
}

async function syncConsentCookie(consent: "accepted" | "declined"): Promise<void> {
  try {
    await fetch("/api/consent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ consent }),
    });
  } catch {
    // Non-fatal if offline; banner preference remains stored
  }
}

interface ConsentState {
  consent: ConsentStatus;
  privacyModalOpen: boolean;
  acceptConsent: () => Promise<void>;
  declineConsent: () => Promise<void>;
  openPrivacyModal: () => void;
  closePrivacyModal: () => void;
  syncReplayFromStoredConsent: () => void;
  resetForTest: () => void;
}

export const useConsentStore = create<ConsentState>((set, get) => ({
  consent: readInitialConsent(),
  privacyModalOpen: false,

  acceptConsent: async () => {
    writeConsent("accepted");
    set({ consent: "accepted", privacyModalOpen: false });
    await syncConsentCookie("accepted");
    void enableSentryReplay();
  },

  declineConsent: async () => {
    writeConsent("declined");
    set({ consent: "declined", privacyModalOpen: false });
    void disableSentryReplay();
    await syncConsentCookie("declined");
  },

  openPrivacyModal: () => set({ privacyModalOpen: true }),
  closePrivacyModal: () => set({ privacyModalOpen: false }),

  syncReplayFromStoredConsent: () => {
    if (get().consent === "accepted") {
      void enableSentryReplay();
    }
  },

  resetForTest: () => set({ consent: "undecided", privacyModalOpen: false }),
}));
