import { useEffect, useState } from "react";
import { parseJsonSafely, type LedgerEntry, type LedgerResponse } from "../types/api";
import { CheckIcon, CopyIcon, ShieldLockIcon } from "./Icons";

interface VerificationState {
  checked: boolean;
  validCount: number;
  totalCount: number;
  chainOk: boolean;
  unsupported: boolean;
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function verifyEntriesInBrowser(
  jwk: JsonWebKey,
  entries: readonly LedgerEntry[],
): Promise<VerificationState> {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    return { checked: true, validCount: 0, totalCount: entries.length, chainOk: false, unsupported: true };
  }
  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey("jwk", jwk, { name: "Ed25519" }, false, ["verify"]);
  } catch {
    return { checked: true, validCount: 0, totalCount: entries.length, chainOk: false, unsupported: true };
  }

  let validCount = 0;
  let chainOk = true;
  const enc = new TextEncoder();

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i]!;
    const nextOlder = entries[i + 1];
    if (nextOlder && entry.prevHash !== nextOlder.entryHash) {
      chainOk = false;
    }
    try {
      const ok = await crypto.subtle.verify(
        { name: "Ed25519" },
        key,
        base64ToBytes(entry.signatureB64) as BufferSource,
        enc.encode(entry.receiptJson),
      );
      if (ok) validCount += 1;
    } catch {
      return { checked: true, validCount: 0, totalCount: entries.length, chainOk: false, unsupported: true };
    }
  }

  return { checked: true, validCount, totalCount: entries.length, chainOk, unsupported: false };
}

export function SignedLedgerPanel() {
  const [ledger, setLedger] = useState<LedgerResponse | null>(null);
  const [verify, setVerify] = useState<VerificationState | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/ledger/recent").then((r) => (r.ok ? r.text() : "")),
      fetch("/.well-known/phone-cloud-pubkey.jwk").then((r) => (r.ok ? r.text() : "")),
    ])
      .then(async ([ledgerRaw, jwkRaw]) => {
        if (!active || !ledgerRaw) return;
        const parsedLedger = parseJsonSafely(ledgerRaw) as LedgerResponse | undefined;
        if (!parsedLedger || !Array.isArray(parsedLedger.entries)) return;
        setLedger(parsedLedger);

        const parsedJwk = parseJsonSafely(jwkRaw) as JsonWebKey | undefined;
        if (parsedJwk && parsedLedger.entries.length > 0) {
          const v = await verifyEntriesInBrowser(parsedJwk, parsedLedger.entries);
          if (active) setVerify(v);
        }
      })
      .catch(() => {
        // Silent in offline/failover mode
      });
    return () => {
      active = false;
    };
  }, []);

  async function copyOfflineVerifyCmd() {
    const cmd = `curl -s https://matejzgela.from.hr/api/ledger/recent | head -c 400 && echo "" && curl -s https://matejzgela.from.hr/.well-known/phone-cloud-pubkey.jwk`;
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <section
      aria-label="Ed25519 signed actuation audit ledger"
      className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5 font-mono text-[10px]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-wider text-emerald-400">
          <ShieldLockIcon className="h-3 w-3 shrink-0" />
          <span>Ed25519 Audit Ledger</span>
        </span>
        <button
          type="button"
          onClick={() => void copyOfflineVerifyCmd()}
          className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-1.5 py-0.5 text-[9px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          {copiedCmd ? <CheckIcon className="h-2.5 w-2.5 text-emerald-400" /> : <CopyIcon className="h-2.5 w-2.5" />}
          <span>{copiedCmd ? "Copied" : "Verify CLI"}</span>
        </button>
      </div>

      <p className="mt-1 text-[9.5px] leading-snug text-[var(--text-muted)]">
        Software-signed tamper-evident server log (no visitor text/PII; not StrongBox TEE).
      </p>

      {verify ? (
        <p
          className={`mt-1.5 rounded border px-2 py-1 text-[9.5px] tabular-nums ${
            verify.unsupported
              ? "border-[var(--border-hairline)] text-[var(--text-muted)]"
              : verify.validCount === verify.totalCount && verify.chainOk
                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                : "border-amber-500/35 bg-amber-500/10 text-amber-300"
          }`}
        >
          {verify.unsupported
            ? "WebCrypto Ed25519 unsupported here — use Verify CLI."
            : `Verified ${verify.validCount}/${verify.totalCount} sigs · Hash chain ${verify.chainOk ? "OK" : "BROKEN"}`}
        </p>
      ) : null}

      {ledger && ledger.entries.length > 0 ? (
        <ul className="mt-2 space-y-1 text-[9px] tabular-nums">
          {ledger.entries.slice(0, 5).map((entry) => (
            <li
              key={entry.seq}
              className="flex items-center justify-between gap-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 py-1"
            >
              <span className="truncate text-[var(--text-secondary)]">
                #{entry.seq} · [{entry.edgePop}] · {entry.entryHash.slice(0, 10)}…
              </span>
              <span className="shrink-0 text-emerald-400">
                {entry.receipt?.amConfirmed ? "am✓" : "signed"}
                {entry.ackSignatureB64 ? " ack✓" : ""}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1.5 text-[9.5px] text-[var(--text-muted)]">
          No signed receipts recorded yet.
        </p>
      )}
    </section>
  );
}
