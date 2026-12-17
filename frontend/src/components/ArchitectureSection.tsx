import {
  ARCHITECTURE_NODES,
  ARCHITECTURE_TRADEOFFS,
  PHONE_CLOUD_ACTUATOR_URL,
} from "../data/profile";
import { ArrowUpRightIcon } from "./Icons";

export function ArchitectureSection() {
  const hasOddTradeoffs = ARCHITECTURE_TRADEOFFS.length % 2 === 1;

  return (
    <section
      id="architecture"
      aria-labelledby="architecture-heading"
      className="border-b border-[var(--border-hairline)] py-12 sm:py-16"
    >
      <div className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6">
        <div className="space-y-2 max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-wider text-emerald-500">
            System Topology
          </p>
          <h2
            id="architecture-heading"
            className="text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl"
          >
            Architecture of This Phone
          </h2>
          <p className="text-sm leading-relaxed text-[var(--text-muted)]">
            Zero cloud VMs. Every HTTP request, SSE frame, and camera actuation terminates on a
            2019 Xiaomi Mi 9T running Termux and Node 22 on my desk in Pula.
          </p>
        </div>

        <ol className="grid gap-3 md:grid-cols-4">
          {ARCHITECTURE_NODES.map((node, index) => (
            <li
              key={node.id}
              className="relative flex flex-col justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between font-mono text-[11px] text-[var(--text-muted)]">
                  <span>STEP {node.step}</span>
                  {index < ARCHITECTURE_NODES.length - 1 ? (
                    <span className="hidden md:inline text-emerald-500" aria-hidden="true">
                      -&gt;
                    </span>
                  ) : (
                    <span className="text-emerald-500">HW</span>
                  )}
                </div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">{node.title}</h3>
                <p className="font-mono text-[11px] text-[var(--text-secondary)]">{node.subtitle}</p>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-[var(--text-muted)]">{node.detail}</p>
            </li>
          ))}
        </ol>

        <div className="grid gap-4 md:grid-cols-2">
          {ARCHITECTURE_TRADEOFFS.map((item, index) => {
            const spanFull = hasOddTradeoffs && index === ARCHITECTURE_TRADEOFFS.length - 1;
            return (
              <article
                key={item.id}
                className={`rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 space-y-2.5${
                  spanFull ? " md:col-span-2" : ""
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">{item.title}</h3>
                  {item.id === "no-live-feed" ? (
                    <a
                      href={PHONE_CLOUD_ACTUATOR_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-600 hover:text-emerald-500 dark:text-emerald-400"
                    >
                      <span>Inspect server.js</span>
                      <ArrowUpRightIcon className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>
                <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                  <span className="font-mono uppercase text-[10px] tracking-wider text-[var(--text-secondary)]">
                    Constraint:{" "}
                  </span>
                  {item.constraint}
                </p>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  <span className="font-mono uppercase text-[10px] tracking-wider text-emerald-500">
                    Decision:{" "}
                  </span>
                  {item.decision}
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
