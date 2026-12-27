import { memo, useCallback, useMemo, useRef, useState } from "react";

type UiDriver = "ng-zorro" | "kendo" | "primeng";

interface ProspectorRow {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly company: string;
  readonly seniority: "VP" | "Director" | "Lead";
  readonly score: number;
  readonly verified: boolean;
}

const PROSPECTOR_ROWS: readonly ProspectorRow[] = [
  { id: "r1", name: "Elena K.", title: "VP Engineering", company: "Northstar Cloud", seniority: "VP", score: 94, verified: true },
  { id: "r2", name: "Marcus T.", title: "Director of Platform", company: "Helios Pay", seniority: "Director", score: 88, verified: true },
  { id: "r3", name: "Sofia R.", title: "Frontend Tech Lead", company: "Veridian AI", seniority: "Lead", score: 91, verified: true },
  { id: "r4", name: "Daniel H.", title: "VP Product", company: "Kestrel Data", seniority: "VP", score: 82, verified: false },
  { id: "r5", name: "Luka M.", title: "Director of Security", company: "Adriatic Ops", seniority: "Director", score: 86, verified: true },
  { id: "r6", name: "Hannah P.", title: "Staff Engineer", company: "Foundry Labs", seniority: "Lead", score: 96, verified: true },
];

const DRIVER_META: Record<
  UiDriver,
  {
    readonly label: string;
    readonly year: string;
    readonly wrapperClass: string;
    readonly headerClass: string;
    readonly rowClass: string;
    readonly badgeClass: string;
    readonly snippet: string;
  }
> = {
  "ng-zorro": {
    label: "ng-zorro",
    year: "2022",
    wrapperClass: "rounded-sm border border-sky-500/30 bg-[#0b1219]",
    headerClass: "bg-sky-500/10 text-sky-300 border-b border-sky-500/25",
    rowClass: "border-b border-sky-500/10 hover:bg-sky-500/[0.06] py-2",
    badgeClass: "rounded-sm border border-sky-500/40 bg-sky-500/15 text-sky-200",
    snippet: `// adapters/table/ng-zorro.adapter.ts\n<nz-table [nzData]="rows" [nzSize]="'small'" />`,
  },
  kendo: {
    label: "Kendo UI",
    year: "2024",
    wrapperClass: "rounded-md border border-amber-500/35 bg-[#120f0a]",
    headerClass: "bg-amber-500/10 text-amber-300 border-b border-amber-500/25 uppercase",
    rowClass: "border-b border-amber-500/10 hover:bg-amber-500/[0.06] py-2.5",
    badgeClass: "rounded border border-amber-500/45 bg-amber-500/15 text-amber-200",
    snippet: `// adapters/table/kendo.adapter.ts\n<kendo-grid [data]="rows" [selectable]="selection" />`,
  },
  primeng: {
    label: "PrimeNG",
    year: "2025",
    wrapperClass: "rounded-xl border border-emerald-500/35 bg-[#08120e]",
    headerClass: "bg-emerald-500/10 text-emerald-300 border-b border-emerald-500/25 tracking-wider",
    rowClass: "border-b border-emerald-500/10 hover:bg-emerald-500/[0.06] py-1.5",
    badgeClass: "rounded-full border border-emerald-500/45 bg-emerald-500/15 text-emerald-200",
    snippet: `// adapters/table/primeng.adapter.ts\n<p-table [value]="rows" [(selection)]="selected" />`,
  },
};

const CELL_COUNT = 48;

interface CoarseCellProps {
  readonly index: number;
  readonly value: number;
  readonly sharedTick: number;
  readonly onRender: () => void;
}

function CoarseCell({ index, value, sharedTick, onRender }: CoarseCellProps) {
  const rendersRef = useRef(0);
  rendersRef.current += 1;
  onRender();
  const isHot = sharedTick > 0;
  return (
    <div
      data-tick={sharedTick}
      className={`rounded border px-1 py-1 text-center font-mono text-[8.5px] tabular-nums transition-colors ${
        isHot
          ? "border-rose-500/45 bg-rose-500/10 text-rose-200"
          : "border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-secondary)]"
      }`}
    >
      <span className="block text-[7.5px] text-[var(--text-muted)]">C{index + 1}</span>
      <span className="font-semibold">{value}</span>
      <span className="block text-[7px] text-rose-300/90">r:{rendersRef.current}</span>
    </div>
  );
}

interface SignalCellProps {
  readonly index: number;
  readonly value: number;
  readonly isChanged: boolean;
  readonly onRender: () => void;
}

const SignalCell = memo(function SignalCell({
  index,
  value,
  isChanged,
  onRender,
}: SignalCellProps) {
  const rendersRef = useRef(0);
  rendersRef.current += 1;
  onRender();
  return (
    <div
      className={`rounded border px-1 py-1 text-center font-mono text-[8.5px] tabular-nums transition-colors ${
        isChanged
          ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-200"
          : "border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-secondary)]"
      }`}
    >
      <span className="block text-[7.5px] text-[var(--text-muted)]">C{index + 1}</span>
      <span className="font-semibold">{value}</span>
      <span className="block text-[7px] text-emerald-300/90">r:{rendersRef.current}</span>
    </div>
  );
});

export function CognismArchitectureLab() {
  const [tab, setTab] = useState<"adapter" | "profiler">("adapter");

  // Tab 1: Strangler-Fig UI Adapter Swap
  const [driver, setDriver] = useState<UiDriver>("primeng");
  const [search, setSearch] = useState("");
  const [seniority, setSeniority] = useState<"ALL" | "VP" | "Director" | "Lead">("ALL");
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(
    () => new Set(["r1", "r3"]),
  );

  // Tab 2: Live 48-Cell Render Profiler
  const [profilerMode, setProfilerMode] = useState<"coarse" | "signals">("signals");
  const [cells, setCells] = useState<number[]>(() =>
    Array.from({ length: CELL_COUNT }, (_, idx) => 60 + ((idx * 7) % 38)),
  );
  const [changedIdx, setChangedIdx] = useState<number | null>(null);
  const [coarseTick, setCoarseTick] = useState(0);
  const [lastBatchCommits, setLastBatchCommits] = useState<number | null>(null);
  const [lastBatchMs, setLastBatchMs] = useState<number | null>(null);
  const batchRenderCounterRef = useRef(0);
  const batchStartMsRef = useRef(0);

  const countRender = useCallback(() => {
    batchRenderCounterRef.current += 1;
  }, []);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return PROSPECTOR_ROWS.filter((row) => {
      if (seniority !== "ALL" && row.seniority !== seniority) return false;
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.title.toLowerCase().includes(q) ||
        row.company.toLowerCase().includes(q)
      );
    });
  }, [search, seniority]);

  function toggleRow(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function triggerSingleCellUpdate() {
    const targetIdx = Math.floor(Math.random() * CELL_COUNT);
    batchRenderCounterRef.current = 0;
    batchStartMsRef.current =
      typeof performance !== "undefined" ? performance.now() : Date.now();
    setChangedIdx(targetIdx);
    setCells((prev) => {
      const next = [...prev];
      next[targetIdx] = Math.min(99, (next[targetIdx] ?? 70) + 1);
      return next;
    });
    if (profilerMode === "coarse") {
      setCoarseTick((t) => t + 1);
    }
    queueMicrotask(() => {
      const end = typeof performance !== "undefined" ? performance.now() : Date.now();
      setLastBatchCommits(batchRenderCounterRef.current);
      setLastBatchMs(Number(Math.max(0, end - batchStartMsRef.current).toFixed(2)));
    });
  }

  const activeDriver = DRIVER_META[driver];

  return (
    <section
      aria-label="Cognism enterprise architecture interactive lab"
      className="space-y-3 rounded-xl border border-emerald-500/35 bg-[#06080a] p-3 font-mono text-[10px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
            Cognism Architecture Lab
          </p>
          <p className="text-[9px] text-[var(--text-muted)]">
            Sanitized interactive simulation · zero proprietary client code
          </p>
        </div>
        <div role="tablist" aria-label="Architecture lab mode" className="flex gap-1">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "adapter"}
            onClick={() => setTab("adapter")}
            className={`cursor-pointer rounded border px-2 py-1 text-[9.5px] ${
              tab === "adapter"
                ? "border-emerald-500/55 bg-emerald-500/15 font-semibold text-emerald-300"
                : "border-[var(--border-hairline)] text-[var(--text-muted)]"
            }`}
          >
            Strangler-Fig Swap
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "profiler"}
            onClick={() => setTab("profiler")}
            className={`cursor-pointer rounded border px-2 py-1 text-[9.5px] ${
              tab === "profiler"
                ? "border-emerald-500/55 bg-emerald-500/15 font-semibold text-emerald-300"
                : "border-[var(--border-hairline)] text-[var(--text-muted)]"
            }`}
          >
            48-Cell Profiler
          </button>
        </div>
      </div>

      {tab === "adapter" ? (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1" role="group" aria-label="UI library adapter driver">
              {(["ng-zorro", "kendo", "primeng"] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={driver === key}
                  onClick={() => setDriver(key)}
                  className={`cursor-pointer rounded border px-2 py-1 text-[9.5px] transition-colors ${
                    driver === key
                      ? "border-emerald-500/55 bg-emerald-500/15 font-semibold text-emerald-300"
                      : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {DRIVER_META[key].label} ({DRIVER_META[key].year})
                </button>
              ))}
            </div>
            <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] text-emerald-300">
              0 lines of feature code changed · 1 adapter swapped
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter contacts or companies…"
              aria-label="Filter contacts"
              className="min-w-[160px] flex-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 py-1 text-[10px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
            <div className="flex gap-1">
              {(["ALL", "VP", "Director", "Lead"] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  aria-pressed={seniority === lvl}
                  onClick={() => setSeniority(lvl)}
                  className={`cursor-pointer rounded border px-1.5 py-1 text-[9px] ${
                    seniority === lvl
                      ? "border-white/35 bg-white/10 text-[var(--text-primary)]"
                      : "border-[var(--border-hairline)] text-[var(--text-muted)]"
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div className={`overflow-x-auto ${activeDriver.wrapperClass}`}>
            <table className="w-full text-left text-[9.5px] tabular-nums">
              <thead className={activeDriver.headerClass}>
                <tr>
                  <th className="px-2 py-1.5">Sel</th>
                  <th className="px-2 py-1.5">Contact</th>
                  <th className="px-2 py-1.5">Role</th>
                  <th className="px-2 py-1.5">Company</th>
                  <th className="px-2 py-1.5 text-right">Score</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => {
                  const checked = selectedIds.has(row.id);
                  return (
                    <tr key={row.id} className={activeDriver.rowClass}>
                      <td className="px-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRow(row.id)}
                          aria-label={`Select ${row.name}`}
                          className="cursor-pointer accent-emerald-500"
                        />
                      </td>
                      <td className="px-2 font-semibold text-[var(--text-primary)]">{row.name}</td>
                      <td className="px-2 text-[var(--text-secondary)]">
                        <span className={`px-1.5 py-0.5 text-[8.5px] ${activeDriver.badgeClass}`}>
                          {row.seniority}
                        </span>
                      </td>
                      <td className="px-2 text-[var(--text-muted)]">{row.company}</td>
                      <td className="px-2 text-right font-semibold text-emerald-400">
                        {row.score}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[9px] text-[var(--text-muted)]">
            <span>
              Preserved state: <strong className="text-emerald-300">{selectedIds.size} selected</strong>{" "}
              · filter &ldquo;{seniority}&rdquo; · query &ldquo;{search || "none"}&rdquo;
            </span>
            <pre className="rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1 text-[8.5px] text-[var(--text-secondary)]">
              {activeDriver.snippet}
            </pre>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1" role="group" aria-label="Change detection strategy">
              <button
                type="button"
                aria-pressed={profilerMode === "coarse"}
                onClick={() => {
                  setProfilerMode("coarse");
                  setChangedIdx(null);
                  setLastBatchCommits(null);
                  setLastBatchMs(null);
                }}
                className={`cursor-pointer rounded border px-2 py-1 text-[9.5px] ${
                  profilerMode === "coarse"
                    ? "border-rose-500/55 bg-rose-500/15 font-semibold text-rose-300"
                    : "border-[var(--border-hairline)] text-[var(--text-muted)]"
                }`}
              >
                Coarse Root Context (48/48)
              </button>
              <button
                type="button"
                aria-pressed={profilerMode === "signals"}
                onClick={() => {
                  setProfilerMode("signals");
                  setChangedIdx(null);
                  setLastBatchCommits(null);
                  setLastBatchMs(null);
                }}
                className={`cursor-pointer rounded border px-2 py-1 text-[9.5px] ${
                  profilerMode === "signals"
                    ? "border-emerald-500/55 bg-emerald-500/15 font-semibold text-emerald-300"
                    : "border-[var(--border-hairline)] text-[var(--text-muted)]"
                }`}
              >
                Fine-Grained Selector (1/48)
              </button>
            </div>

            <button
              type="button"
              onClick={triggerSingleCellUpdate}
              className="cursor-pointer rounded border border-emerald-500/55 bg-emerald-600 px-2.5 py-1 text-[9.5px] font-semibold text-white hover:bg-emerald-500"
            >
              Update 1 Row Score
            </button>
          </div>

          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1.5 tabular-nums"
          >
            <span className="text-[var(--text-secondary)]">
              Real child renders on last update:{" "}
              <strong
                className={
                  profilerMode === "coarse" ? "text-rose-400" : "text-emerald-400"
                }
              >
                {lastBatchCommits !== null ? `${lastBatchCommits}/${CELL_COUNT}` : "Click Update"}
              </strong>
            </span>
            <span className="text-[var(--text-muted)]">
              Measured frame delta: {lastBatchMs !== null ? `${lastBatchMs}ms` : "—"}
            </span>
          </div>

          <div className="grid grid-cols-6 gap-1 sm:grid-cols-8">
            {cells.map((value, idx) =>
              profilerMode === "coarse" ? (
                <CoarseCell
                  key={`c-${idx}`}
                  index={idx}
                  value={value}
                  sharedTick={coarseTick}
                  onRender={countRender}
                />
              ) : (
                <SignalCell
                  key={`s-${idx}`}
                  index={idx}
                  value={value}
                  isChanged={changedIdx === idx}
                  onRender={countRender}
                />
              ),
            )}
          </div>
        </div>
      )}
    </section>
  );
}
