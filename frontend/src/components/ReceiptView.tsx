import { useEffect, useState } from "react";
import { SITE_URL } from "../data/profile";
import { formatUptime } from "../lib/format";
import { parseJsonSafely, type ReceiptResponse } from "../types/api";
import {
  ArrowLeftIcon,
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  ShieldLockIcon,
} from "./Icons";

interface ReceiptViewProps {
  readonly pingId: string;
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function verifyReceipt(receipt: ReceiptResponse): Promise<"verified" | "invalid" | "unsupported"> {
  if (typeof crypto === "undefined" || !crypto.subtle) return "unsupported";
  try {
    const key = await crypto.subtle.importKey(
      "jwk",
      receipt.publicJwk,
      { name: "Ed25519" },
      false,
      ["verify"],
    );
    const ok = await crypto.subtle.verify(
      { name: "Ed25519" },
      key,
      base64ToBytes(receipt.signatureB64) as BufferSource,
      new TextEncoder().encode(receipt.receiptJson),
    );
    return ok ? "verified" : "invalid";
  } catch {
    return "unsupported";
  }
}

function downloadReceiptPng(receipt: ReceiptResponse, verifyState: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.fillStyle = "#07090b";
  ctx.fillRect(0, 0, 1200, 630);

  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= 1200; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 630);
    ctx.stroke();
  }
  for (let y = 0; y <= 630; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1200, y);
    ctx.stroke();
  }

  ctx.fillStyle = "#0c1013";
  ctx.strokeStyle = "rgba(16,185,129,0.45)";
  ctx.lineWidth = 2;
  ctx.fillRect(72, 72, 1056, 486);
  ctx.strokeRect(72, 72, 1056, 486);

  ctx.fillStyle = "#34d399";
  ctx.font = "600 22px ui-monospace, Menlo, monospace";
  ctx.fillText("XIAOMI MI 9T · PULA, HR · ED25519 ACTUATION RECEIPT", 120, 145);

  ctx.fillStyle = "#f4f4f5";
  ctx.font = "700 54px system-ui, -apple-system, sans-serif";
  ctx.fillText(`Physical Desk Ping #${receipt.seq}`, 120, 225);

  ctx.fillStyle = "#a1a1aa";
  ctx.font = "400 24px ui-monospace, Menlo, monospace";
  ctx.fillText(`Edge PoP: [${receipt.edgePop}]   ·   Status: ${verifyState.toUpperCase()}`, 120, 282);

  const r = receipt.receipt;
  const rows: Array<[string, string]> = [
    ["AM LAUNCH", r?.amLaunchMs != null ? `${r.amLaunchMs}ms` : "dispatched"],
    ["MOTOR HOLD", `${r?.holdMs ?? 3500}ms`],
    ["CURRENT Δ", r?.currentDeltaMa != null ? `${r.currentDeltaMa > 0 ? "+" : ""}${r.currentDeltaMa}mA` : "—"],
    ["TEMP", r?.batteryTempC != null ? `${r.batteryTempC.toFixed(1)}°C` : "N/A"],
  ];

  rows.forEach(([label, val], idx) => {
    const x = 120 + idx * 245;
    ctx.fillStyle = "#11161a";
    ctx.fillRect(x, 330, 220, 108);
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.strokeRect(x, 330, 220, 108);
    ctx.fillStyle = "#8b949e";
    ctx.font = "500 16px ui-monospace, Menlo, monospace";
    ctx.fillText(label, x + 20, 368);
    ctx.fillStyle = "#34d399";
    ctx.font = "700 28px ui-monospace, Menlo, monospace";
    ctx.fillText(val, x + 20, 412);
  });

  ctx.fillStyle = "#71717a";
  ctx.font = "400 18px ui-monospace, Menlo, monospace";
  ctx.fillText(`SHA-256: ${receipt.entryHash.slice(0, 48)}…`, 120, 492);
  ctx.fillStyle = "#d4d4d8";
  ctx.font = "500 20px ui-monospace, Menlo, monospace";
  ctx.fillText(`${SITE_URL}/r/${receipt.pingId}  ·  Zero visitor PII stored`, 120, 528);

  const link = document.createElement("a");
  link.download = `mi9t-ping-${receipt.seq}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

export function ReceiptView({ pingId }: ReceiptViewProps) {
  const [receipt, setReceipt] = useState<ReceiptResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [verifyState, setVerifyState] = useState<"checking" | "verified" | "invalid" | "unsupported">("checking");
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetch(`/api/receipt/${encodeURIComponent(pingId)}`)
      .then(async (res) => {
        if (!active) return;
        if (res.status === 404) {
          setError("Receipt not found or predates the Ed25519 ledger.");
          setLoading(false);
          return;
        }
        if (!res.ok) {
          setError(`Failed to load receipt (HTTP ${res.status}).`);
          setLoading(false);
          return;
        }
        const parsed = parseJsonSafely(await res.text()) as ReceiptResponse | undefined;
        if (!parsed || typeof parsed.entryHash !== "string" || !parsed.publicJwk) {
          setError("Unexpected receipt payload.");
          setLoading(false);
          return;
        }
        setReceipt(parsed);
        setLoading(false);
        const result = await verifyReceipt(parsed);
        if (active) setVerifyState(result);
      })
      .catch(() => {
        if (!active) return;
        setError("Could not reach Mi 9T origin to fetch receipt.");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [pingId]);

  const shareUrl = `${SITE_URL}/r/${encodeURIComponent(pingId)}`;

  async function handleCopyShareUrl() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <div className="bg-blueprint-grid flex min-h-dvh w-full items-center justify-center bg-[var(--bg-canvas)] px-4 py-10 text-[var(--text-primary)]">
      <article className="w-full max-w-2xl rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)]/96 p-6 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
          <a
            href="/"
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            <span>Back to MatejOS</span>
          </a>
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-emerald-400">
            <ShieldLockIcon className="h-3.5 w-3.5" />
            <span>Ed25519 Actuation Receipt</span>
          </span>
        </div>

        {loading ? (
          <p className="py-10 text-center font-mono text-xs text-[var(--text-muted)]">
            Fetching signed actuation log from Xiaomi Mi 9T…
          </p>
        ) : error ? (
          <div className="py-8 text-center space-y-3">
            <p className="font-mono text-xs text-rose-400">{error}</p>
            <a
              href="/#actuator"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 font-mono text-xs font-semibold text-white hover:bg-emerald-500"
            >
              Pop the camera yourself →
            </a>
          </div>
        ) : receipt ? (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  Xiaomi Mi 9T · Pula, Croatia · Routed via [{receipt.edgePop}]
                </p>
                <h1 className="mt-1 text-2xl font-semibold tracking-tight">
                  Physical Desk Ping #{receipt.seq}
                </h1>
              </div>
              <span
                className={`rounded-md border px-2.5 py-1 font-mono text-[10.5px] font-semibold uppercase ${
                  verifyState === "verified"
                    ? "border-emerald-500/45 bg-emerald-500/10 text-emerald-300"
                    : verifyState === "invalid"
                      ? "border-rose-500/45 bg-rose-500/10 text-rose-300"
                      : "border-amber-500/45 bg-amber-500/10 text-amber-300"
                }`}
              >
                {verifyState === "verified"
                  ? "Ed25519 Verified"
                  : verifyState === "invalid"
                    ? "Signature Invalid"
                    : verifyState === "unsupported"
                      ? "WebCrypto Unavail"
                      : "Verifying…"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 font-mono sm:grid-cols-4">
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3">
                <span className="block text-[9px] uppercase text-[var(--text-muted)]">AM Launch</span>
                <span className="mt-0.5 block text-sm font-semibold tabular-nums text-emerald-400">
                  {receipt.receipt?.amLaunchMs != null ? `${receipt.receipt.amLaunchMs}ms` : "—"}
                </span>
              </div>
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3">
                <span className="block text-[9px] uppercase text-[var(--text-muted)]">Hold Time</span>
                <span className="mt-0.5 block text-sm font-semibold tabular-nums">
                  {receipt.receipt?.holdMs ?? 3500}ms
                </span>
              </div>
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3">
                <span className="block text-[9px] uppercase text-[var(--text-muted)]">Current Δ</span>
                <span className="mt-0.5 block text-sm font-semibold tabular-nums text-amber-300">
                  {receipt.receipt?.currentDeltaMa != null
                    ? `${receipt.receipt.currentDeltaMa > 0 ? "+" : ""}${receipt.receipt.currentDeltaMa}mA`
                    : "—"}
                </span>
              </div>
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3">
                <span className="block text-[9px] uppercase text-[var(--text-muted)]">Temp / Up</span>
                <span className="mt-0.5 block text-sm font-semibold tabular-nums">
                  {receipt.receipt?.batteryTempC != null
                    ? `${receipt.receipt.batteryTempC.toFixed(1)}°C`
                    : "N/A"}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 rounded-lg border border-[var(--border-hairline)] bg-[#06080a] p-3 font-mono text-[10px]">
              <div className="flex justify-between gap-3">
                <span className="text-[var(--text-muted)]">Timestamp</span>
                <span className="tabular-nums text-[var(--text-secondary)]">
                  {receipt.receipt?.ts ?? "—"}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[var(--text-muted)]">Uptime at Ping</span>
                <span className="tabular-nums text-[var(--text-secondary)]">
                  {receipt.receipt?.uptimeSec != null
                    ? formatUptime(receipt.receipt.uptimeSec)
                    : "—"}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[var(--text-muted)]">Entry Hash</span>
                <span className="truncate text-emerald-400">{receipt.entryHash}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[var(--text-muted)]">PubKey ID</span>
                <span className="text-[var(--text-secondary)]">{receipt.pubkeyFingerprint}</span>
              </div>
            </div>

            <p className="font-mono text-[10px] text-[var(--text-muted)]">
              Zero-PII receipt: visitor name, note, and custom replies are never exposed publicly.
              Software-signed tamper-evident log (not StrongBox TEE).
            </p>

            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-hairline)] pt-4">
              <button
                type="button"
                onClick={() => void handleCopyShareUrl()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] hover:border-emerald-500/45"
              >
                {copiedLink ? <CheckIcon className="h-3.5 w-3.5 text-emerald-400" /> : <CopyIcon className="h-3.5 w-3.5" />}
                <span>{copiedLink ? "Receipt Link Copied" : "Copy Receipt Link"}</span>
              </button>
              <button
                type="button"
                onClick={() => downloadReceiptPng(receipt, verifyState)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] hover:border-emerald-500/45"
              >
                <DownloadIcon className="h-3.5 w-3.5" />
                <span>Download PNG Card</span>
              </button>
              <a
                href="/#actuator"
                className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 font-mono text-xs font-semibold text-white hover:bg-emerald-500"
              >
                Pop the camera yourself →
              </a>
            </div>
          </div>
        ) : null}
      </article>
    </div>
  );
}
