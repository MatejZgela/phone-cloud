import { useEffect, useState } from "react";
import {
  ARCHITECTURE_NODES,
  ARCHITECTURE_TRADEOFFS,
  HARDWARE_HARDENING,
  PHONE_CLOUD_REPO_URL,
} from "../../data/profile";
import { probeEdgeFailoverArmed } from "../../lib/failover";
import { formatUptime } from "../../lib/format";
import { useOsStore } from "../../stores/useOsStore";
import { useTelemetryStore } from "../../stores/useTelemetryStore";
import { AlertTriangleIcon, ArrowUpRightIcon, ChevronDownIcon } from "../Icons";

export function ArchitectureScreen() {
  const selectedItemId = useOsStore((s) => s.selectedItemId);
  const setSelectedItemId = useOsStore((s) => s.setSelectedItemId);
  const data = useTelemetryStore((s) => s.data);
  const ssePulseSeq = useTelemetryStore((s) => s.ssePulseSeq);
  const hardwareCameraPhase = useTelemetryStore((s) => s.hardwareCameraPhase);
  const failoverMode = useTelemetryStore((s) => s.failoverMode);
  const failoverDrill = useTelemetryStore((s) => s.failoverDrill);

  const [localNodeId, setLocalNodeId] = useState<string>(
    selectedItemId ?? ARCHITECTURE_NODES[0]?.id ?? "tunnel",
  );
  const [openTradeoffId, setOpenTradeoffId] = useState<string>(
    ARCHITECTURE_TRADEOFFS[0]?.id ?? "battery-cap",
  );
  const [workerArmed, setWorkerArmed] = useState<boolean | null>(
    failoverDrill ? true : null,
  );

  useEffect(() => {
    if (failoverDrill) {
      setWorkerArmed(true);
      return;
    }
    let active = true;
    void probeEdgeFailoverArmed().then((armed) => {
      if (active) setWorkerArmed(armed);
    });
    return () => {
      active = false;
    };
  }, [failoverDrill]);

  const activeNodeId =
    selectedItemId && ARCHITECTURE_NODES.some((n) => n.id === selectedItemId)
      ? selectedItemId
      : localNodeId;
  const activeNode =
    ARCHITECTURE_NODES.find((node) => node.id === activeNodeId) ??
    ARCHITECTURE_NODES[0];

  const isPinging =
    hardwareCameraPhase === "intent_sent" || hardwareCameraPhase === "motor_up";

  function selectNode(nodeId: string) {
    setLocalNodeId(nodeId);
    setSelectedItemId(nodeId, false);
  }

  function getLiveNodeStat(nodeId: string): string | null {
    if (!data || failoverMode) return null;
    switch (nodeId) {
      case "tunnel":
        return data.activeStreams !== undefined
          ? `${data.activeStreams}/${data.maxStreams ?? 50} SSE`
          : null;
      case "termux":
        return formatUptime(data.uptimeSec);
      case "node":
        return `${data.memUsedPct}% RAM`;
      case "hardware":
        return isPinging ? "LIVE" : `${data.totalPings} pings`;
      default:
        return null;
    }
  }

  function triggerChaosDrill() {
    window.location.href = `${window.location.pathname}?failover_drill=1#architecture`;
  }

  function exitChaosDrill() {
    window.location.href = `${window.location.pathname}#architecture`;
  }

  return (
    <div className="os-scroll-hidden h-full w-full space-y-3 px-3 py-2.5">
      {/* Interactive 4-Node Live Packet Pipeline */}
      <section aria-label="4-node system pipeline">
        <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
          <span>Zero-Port Pipeline (Tap Node)</span>
          <span className={isPinging ? "text-amber-400" : "text-emerald-400"}>
            {isPinging ? "COMMAND PKT" : "4 NODES"}
          </span>
        </div>

        <ol className="space-y-1">
          {ARCHITECTURE_NODES.map((node, idx) => {
            const isSelected = node.id === activeNode?.id;
            const liveStat = getLiveNodeStat(node.id);
            return (
              <li key={node.id}>
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => selectNode(node.id)}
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
                  <div className="flex shrink-0 flex-col items-end gap-0.5 font-mono">
                    <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-1.5 py-0.5 text-[9px] text-[var(--text-secondary)]">
                      {node.sourceFile}
                    </span>
                    {liveStat ? (
                      <span className="text-[8.5px] tabular-nums text-emerald-400/90">
                        {liveStat}
                      </span>
                    ) : null}
                  </div>
                </button>
                {idx < ARCHITECTURE_NODES.length - 1 ? (
                  <div
                    aria-hidden="true"
                    className="relative mx-auto flex h-3 w-4 items-center justify-center"
                  >
                    <div
                      className={`h-full w-[1px] ${
                        isPinging ? "bg-amber-400/70" : "bg-emerald-500/45"
                      }`}
                    />
                    {isPinging ? (
                      <span className="arch-packet-down absolute top-0 h-1.5 w-1.5 rounded-full bg-amber-400" />
                    ) : ssePulseSeq > 0 && !failoverMode ? (
                      <span
                        key={`${node.id}-${ssePulseSeq}`}
                        className="arch-packet-up absolute bottom-0 h-1 w-1 rounded-full bg-emerald-400"
                      />
                    ) : null}
                  </div>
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

      {/* Live Cloudflare Edge Failover Chaos Drill */}
      <section
        aria-label="Edge failover chaos drill"
        className="rounded-lg border border-amber-500/30 bg-amber-500/[0.06] p-2.5"
      >
        <div className="flex items-center justify-between gap-1.5 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-amber-300">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangleIcon className="h-3 w-3 shrink-0" />
            <span>
              {failoverDrill
                ? "Chaos Drill Active"
                : workerArmed === true
                  ? "Edge Failover Chaos Drill"
                  : "Edge Failover Worker"}
            </span>
          </span>
          {!failoverDrill && workerArmed === false ? (
            <span className="rounded border border-white/15 bg-[var(--bg-inset)] px-1.5 py-0.5 text-[8.5px] font-normal text-[var(--text-muted)]">
              Route Pending
            </span>
          ) : null}
        </div>
        <p className="mt-1 text-[10.5px] leading-snug text-[var(--text-secondary)]">
          {failoverDrill
            ? "You are viewing the real Cloudflare Worker static mirror for this tab only—the Mi 9T origin was bypassed."
            : workerArmed === false
              ? "Worker ready in repo (edge-failover/worker.js) · Cloudflare route pending before live Chaos Drill can arm."
              : "Test the Cloudflare Worker static fallback for your tab only (zero impact on the Mi 9T or other visitors)."}
        </p>
        {failoverDrill || workerArmed === true ? (
          <button
            type="button"
            onClick={failoverDrill ? exitChaosDrill : triggerChaosDrill}
            className="mt-2 w-full cursor-pointer rounded-md border border-amber-500/45 bg-amber-500/15 px-3 py-1.5 font-mono text-[10px] font-semibold text-amber-200 transition-colors hover:bg-amber-500/25"
          >
            {failoverDrill
              ? "Reconnect to Mi 9T Origin →"
              : "Simulate Pula Fiber Cut →"}
          </button>
        ) : (
          <a
            href={`${PHONE_CLOUD_REPO_URL}/blob/master/edge-failover/worker.js`}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex w-full items-center justify-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 font-mono text-[10px] text-[var(--text-secondary)] transition-colors hover:border-amber-500/40 hover:text-amber-200"
          >
            <span>Inspect edge-failover/worker.js</span>
            <ArrowUpRightIcon className="h-3 w-3" />
          </a>
        )}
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
                    selectNode(item.relatedNodeId);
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
