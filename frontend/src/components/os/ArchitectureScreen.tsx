import { useState } from "react";
import {
  ARCHITECTURE_NODES,
  ARCHITECTURE_TRADEOFFS,
  HARDWARE_HARDENING,
} from "../../data/profile";
import { ArrowUpRightIcon, ChevronDownIcon } from "../Icons";

export function ArchitectureScreen() {
  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    ARCHITECTURE_NODES[0]?.id ?? "tunnel",
  );
  const [openTradeoffId, setOpenTradeoffId] = useState<string>(
    ARCHITECTURE_TRADEOFFS[0]?.id ?? "battery-cap",
  );

  const activeNode =
    ARCHITECTURE_NODES.find((node) => node.id === selectedNodeId) ??
    ARCHITECTURE_NODES[0];

  return (
    <div className="os-scroll-hidden h-full w-full space-y-3 px-3 py-2.5">
      {/* Interactive 4-Node Pipeline */}
      <section aria-label="4-node system pipeline">
        <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
          <span>Zero-Port Pipeline (Tap Node)</span>
          <span className="text-emerald-400">4 NODES</span>
        </div>

        <ol className="space-y-1">
          {ARCHITECTURE_NODES.map((node, idx) => {
            const isSelected = node.id === activeNode?.id;
            return (
              <li key={node.id}>
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedNodeId(node.id)}
                  className={`flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                    isSelected
                      ? "border-emerald-500/60 bg-emerald-500/10"
                      : "border-[var(--border-hairline)] bg-[var(--bg-card)] hover:border-white/25"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-mono text-[10px]">
                      <span className="font-semibold text-emerald-400">{node.step}</span>
                      <span
                        title={node.title}
                        className="truncate font-semibold text-[var(--text-primary)]"
                      >
                        {node.title}
                      </span>
                    </div>
                    <p
                      title={node.subtitle}
                      className="truncate font-mono text-[9.5px] text-[var(--text-muted)]"
                    >
                      {node.subtitle}
                    </p>
                  </div>
                  <span className="shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--text-secondary)]">
                    {node.sourceFile}
                  </span>
                </button>
                {idx < ARCHITECTURE_NODES.length - 1 ? (
                  <div
                    aria-hidden="true"
                    className="mx-auto h-1.5 w-[1px] bg-emerald-500/45"
                  />
                ) : null}
              </li>
            );
          })}
        </ol>

        {activeNode ? (
          <div className="mt-2 rounded-lg border border-emerald-500/30 bg-[var(--bg-card)] p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                {activeNode.step} // {activeNode.title}
              </span>
              <a
                href={activeNode.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--text-secondary)] underline decoration-[var(--border-hairline)] underline-offset-2 hover:text-emerald-400"
              >
                <span>{activeNode.sourceFile}</span>
                <ArrowUpRightIcon className="h-3 w-3" />
              </a>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
              {activeNode.detail}
            </p>
          </div>
        ) : null}
      </section>

      {/* Architecture Tradeoffs */}
      <section aria-label="Architecture tradeoffs">
        <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
          {ARCHITECTURE_TRADEOFFS.length} Architecture Tradeoffs
        </p>

        <div className="space-y-1.5">
          {ARCHITECTURE_TRADEOFFS.map((item) => {
            const isOpen = openTradeoffId === item.id;
            return (
              <div
                key={item.id}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)]"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => {
                    setOpenTradeoffId(isOpen ? "" : item.id);
                    setSelectedNodeId(item.relatedNodeId);
                  }}
                  className="flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-2 px-2.5 py-2 text-left"
                >
                  <span className="text-[11px] font-semibold text-[var(--text-primary)]">
                    {item.shortLabel}
                  </span>
                  <ChevronDownIcon
                    className={`h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform ${
                      isOpen ? "rotate-180 text-emerald-400" : ""
                    }`}
                  />
                </button>
                {isOpen ? (
                  <div className="space-y-1.5 border-t border-[var(--border-hairline)] px-2.5 py-2 text-[11px] leading-relaxed">
                    <p className="text-[var(--text-muted)]">
                      <span className="font-mono text-[9.5px] uppercase text-amber-400">
                        Constraint:{" "}
                      </span>
                      {item.constraint}
                    </p>
                    <p className="text-[var(--text-secondary)]">
                      <span className="font-mono text-[9.5px] uppercase text-emerald-400">
                        Decision:{" "}
                      </span>
                      {item.decision}
                    </p>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* Termux Environment & Hardware Hardening */}
      <section aria-label="Termux environment hardening">
        <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
          Termux Environment Hardening
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {HARDWARE_HARDENING.map((item) => (
            <div
              key={item.id}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-2 font-mono"
            >
              <span className="block text-[9px] text-[var(--text-muted)]">{item.label}</span>
              <span
                className={`mt-0.5 block text-[10px] font-semibold ${
                  item.tone === "emerald"
                    ? "text-emerald-400"
                    : item.tone === "amber"
                      ? "text-amber-400"
                      : "text-[var(--text-primary)]"
                }`}
              >
                {item.value}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
