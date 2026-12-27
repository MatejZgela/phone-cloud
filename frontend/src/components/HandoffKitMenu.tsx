import { useEffect, useRef, useState } from "react";
import { buildSlackBrief } from "../data/profile";
import { getRoleLensMeta } from "../lib/roleLens";
import { useOsStore } from "../stores/useOsStore";
import { CheckIcon, CopyIcon, PrinterIcon } from "./Icons";

interface HandoffKitMenuProps {
  readonly compact?: boolean;
  readonly align?: "left" | "right";
  readonly openUp?: boolean;
}

export function HandoffKitMenu({
  compact = false,
  align = "left",
  openUp = false,
}: HandoffKitMenuProps) {
  const roleLens = useOsStore((s) => s.roleLens);
  const [open, setOpen] = useState(false);
  const [copiedMode, setCopiedMode] = useState<"slack" | "ats" | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const lensMeta = getRoleLensMeta(roleLens);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function handleCopy(mode: "slack" | "ats") {
    try {
      await navigator.clipboard.writeText(buildSlackBrief(roleLens, mode));
      setCopiedMode(mode);
      setTimeout(() => setCopiedMode(null), 1800);
    } catch {
      // Clipboard blocked in restricted context
    }
  }

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] font-mono transition-colors hover:border-emerald-500/45 hover:text-[var(--text-primary)] ${
          compact
            ? "px-2 py-1 text-[10px] text-[var(--text-secondary)]"
            : "px-2.5 py-1.5 text-[10px] text-[var(--text-secondary)]"
        }`}
      >
        <CopyIcon className="h-3 w-3 text-emerald-400" />
        <span>Forward to HM</span>
      </button>

      {open ? (
        <div
          role="menu"
          className={`absolute z-40 w-60 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-2 font-mono text-[10px] shadow-2xl ${
            openUp ? "bottom-full mb-1.5" : "top-full mt-1.5"
          } ${align === "right" ? "right-0" : "left-0"}`}
        >
          <p className="mb-1.5 border-b border-[var(--border-hairline)] px-1.5 pb-1 text-[9px] uppercase tracking-wider text-emerald-400">
            Tailored for: {lensMeta.shortLabel} Lens
          </p>
          <button
            type="button"
            role="menuitem"
            onClick={() => void handleCopy("slack")}
            className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[var(--text-secondary)] hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
          >
            <span>Copy Slack / Teams Pitch</span>
            {copiedMode === "slack" ? (
              <CheckIcon className="h-3 w-3 text-emerald-400" />
            ) : (
              <CopyIcon className="h-3 w-3 opacity-60" />
            )}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => void handleCopy("ats")}
            className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[var(--text-secondary)] hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
          >
            <span>Copy 4-Line ATS / Email Note</span>
            {copiedMode === "ats" ? (
              <CheckIcon className="h-3 w-3 text-emerald-400" />
            ) : (
              <CopyIcon className="h-3 w-3 opacity-60" />
            )}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              window.print();
            }}
            className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[var(--text-secondary)] hover:bg-white/[0.06] hover:text-[var(--text-primary)]"
          >
            <span>Print 1-Page Dossier (PDF)</span>
            <PrinterIcon className="h-3 w-3 opacity-60" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
