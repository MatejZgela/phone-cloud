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

export const NODE_VERIFY_LEDGER_CMD = `node -e "import('node:crypto').then(async ({verify,createPublicKey,createHash})=>{const b='https://matejzgela.from.hr';const [j,l]=await Promise.all([fetch(b+'/.well-known/phone-cloud-pubkey.jwk').then(r=>r.json()),fetch(b+'/api/ledger/recent').then(r=>r.json())]);const k=createPublicKey({key:j,format:'jwk'});const e=l.entries||[];for(let i=0;i<e.length;i++){const x=e[i],p=e[i+1];const h=createHash('sha256').update(x.receiptJson).digest('hex');if(h!==x.entryHash)throw new Error('Hash mismatch #'+x.seq);if(p&&x.prevHash!==p.entryHash)throw new Error('Chain break #'+x.seq);if(!verify(null,Buffer.from(x.receiptJson),k,Buffer.from(x.signatureB64,'base64')))throw new Error('Bad sig #'+x.seq)}console.log('OK ('+e.length+'/'+e.length+' Ed25519 signatures + hash chain verified)')})"`;

function flipOneByteInReceipt(receiptJson: string): string {
  if (!receiptJson) return "x";
  const lastIdx = receiptJson.length - 1;
  const ch = receiptJson[lastIdx];
  const replacement = ch === "}" ? " " : "}";
  return `${receiptJson.slice(0, lastIdx)}${replacement}`;
}

export function SignedLedgerPanel() {
  const [ledger, setLedger] = useState<LedgerResponse | null>(null);
  const [pubkeyJwk, setPubkeyJwk] = useState<JsonWebKey | null>(null);
  const [verify, setVerify] = useState<VerificationState | null>(null);
  const [tamperSimulated, setTamperSimulated] = useState(false);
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
        if (parsedJwk) {
          setPubkeyJwk(parsedJwk);
        }
      })
      .catch(() => {
        // Silent in offline/failover mode
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!pubkeyJwk || !ledger || ledger.entries.length === 0) return;
    let active = true;
    const entriesToCheck = tamperSimulated
      ? ledger.entries.map((entry, idx) =>
          idx === 0
            ? { ...entry, receiptJson: flipOneByteInReceipt(entry.receiptJson) }
            : entry,
        )
      : ledger.entries;

    void verifyEntriesInBrowser(pubkeyJwk, entriesToCheck).then((result) => {
      if (active) setVerify(result);
    });
    return () => {
      active = false;
    };
  }, [ledger, pubkeyJwk, tamperSimulated]);

  async function copyOfflineVerifyCmd() {
    try {
      await navigator.clipboard.writeText(NODE_VERIFY_LEDGER_CMD);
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
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="inline-flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-wider text-emerald-400">
          <ShieldLockIcon className="h-3 w-3 shrink-0" />
          <span>Ed25519 Audit Ledger</span>
        </span>
        <div className="flex items-center gap-1.5">
          {ledger && ledger.entries.length > 0 && pubkeyJwk ? (
            <button
              type="button"
              aria-pressed={tamperSimulated}
              onClick={() => setTamperSimulated((prev) => !prev)}
              className={`cursor-pointer rounded border px-1.5 py-0.5 text-[9px] transition-colors ${
                tamperSimulated
                  ? "border-rose-500/60 bg-rose-500/15 font-semibold text-rose-300"
                  : "border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-muted)] hover:border-amber-500/45 hover:text-amber-300"
              }`}
            >
              {tamperSimulated ? "Restore Receipt" : "Simulate 1-Byte Tamper"}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void copyOfflineVerifyCmd()}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-1.5 py-0.5 text-[9px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            {copiedCmd ? <CheckIcon className="h-2.5 w-2.5 text-emerald-400" /> : <CopyIcon className="h-2.5 w-2.5" />}
            <span>{copiedCmd ? "Copied Node CLI" : "Verify CLI"}</span>
          </button>
        </div>
      </div>

      <p className="mt-1 text-[9.5px] leading-snug text-[var(--text-muted)]">
        Software-signed tamper-evident server log (no visitor text/PII; not StrongBox TEE).
      </p>

      {verify ? (
        <p
          role="status"
          className={`mt-1.5 rounded border px-2 py-1 text-[9.5px] tabular-nums ${
            verify.unsupported
              ? "border-[var(--border-hairline)] text-[var(--text-muted)]"
              : tamperSimulated && verify.validCount < verify.totalCount
                ? "border-rose-500/45 bg-rose-500/12 font-semibold text-rose-300"
                : verify.validCount === verify.totalCount && verify.chainOk
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                  : "border-amber-500/35 bg-amber-500/10 text-amber-300"
          }`}
        >
          {verify.unsupported
            ? "WebCrypto Ed25519 unsupported here — run Verify CLI in Node 22."
            : tamperSimulated && verify.validCount < verify.totalCount
              ? `TAMPER DETECTED · ${verify.validCount}/${verify.totalCount} sigs valid — WebCrypto rejected mutated receipt`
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
