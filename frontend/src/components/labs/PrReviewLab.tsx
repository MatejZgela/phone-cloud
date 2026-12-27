import { useState } from "react";

interface PrCase {
  readonly id: string;
  readonly title: string;
  readonly domain: string;
  readonly severity: "Blocking" | "High-Risk Blocking";
  readonly bugLineIndex: number;
  readonly diffLines: readonly string[];
  readonly failureMode: string;
  readonly patch: string;
  readonly mentoringNote: string;
}

const PR_CASES: readonly PrCase[] = [
  {
    id: "rxjs-race",
    title: "PR #418 · Search-as-you-type race",
    domain: "Angular / RxJS",
    severity: "Blocking",
    bugLineIndex: 3,
    diffLines: [
      "+ this.searchInput.valueChanges.pipe(",
      "+   debounceTime(200),",
      "+   distinctUntilChanged(),",
      "+   mergeMap((q) => this.api.searchProspects(q)),",
      "+ ).subscribe((res) => {",
      "+   this.rows.set(res.items);",
      "+ });",
    ],
    failureMode:
      "mergeMap keeps every in-flight HTTP call alive and emits in arrival order. A slow response for 'co' can overwrite the newer response for 'cognism', leaving stale B2B data on screen—and the subscription never tears down on destroy.",
    patch:
      "switchMap((q) => this.api.searchProspects(q)),\ntakeUntilDestroyed(this.destroyRef),",
    mentoringNote:
      "Great catch extracting the debounce. One subtle edge case under spotty Wi-Fi: mergeMap lets older requests overwrite newer ones. Swapping to switchMap + takeUntilDestroyed fixes both the race and the teardown leak in 2 lines—happy to approve once updated!",
  },
  {
    id: "zustand-selector",
    title: "PR #509 · Unstable selector render storm",
    domain: "React / Zustand",
    severity: "Blocking",
    bugLineIndex: 1,
    diffLines: [
      "+ export function TelemetryBadge() {",
      "+   const { temp, ram } = useTelemetryStore((s) => ({",
      "+     temp: s.data?.batteryTempC,",
      "+     ram: s.data?.memUsedPct,",
      "+   }));",
      "+   return <span>{temp}°C · {ram}%</span>;",
      "+ }",
    ],
    failureMode:
      "Returning a fresh object literal inside the selector breaks Object.is equality on every store tick (even unrelated ping_trace or cooldown ticks), triggering pointless re-renders across every consumer.",
    patch:
      "const temp = useTelemetryStore((s) => s.data?.batteryTempC);\nconst ram = useTelemetryStore((s) => s.data?.memUsedPct);",
    mentoringNote:
      "Clean component! Small perf footgun here: selecting an inline object allocates a new reference on every SSE tick so React re-renders even when temp/ram are unchanged. Splitting into two atomic selectors (or wrapping with useShallow) keeps ticks surgical.",
  },
  {
    id: "shell-rls",
    title: "PR #612 · Command interpolation in actuator",
    domain: "Node / Security",
    severity: "High-Risk Blocking",
    bugLineIndex: 2,
    diffLines: [
      "+ import { exec } from 'node:child_process';",
      "+ app.post('/api/ping-desk', (req, res) => {",
      "+   const note = req.body.note ?? '';",
      "+   exec(`am start -a STILL_IMAGE_CAMERA --es note \"${note}\"`, cb);",
      "+   res.json({ ok: true });",
      "+ });",
    ],
    failureMode:
      "Interpolating untrusted req.body.note into a shell string enables arbitrary command execution on the Termux host (`\"; rm -rf ~; #`). Additionally, returning 200 before the actuator resolves masks hardware failures and bypasses the mutex.",
    patch:
      "const safeNote = sanitizeText(req.body?.note, 120);\nawait execFileAsync('am', ['start', '-a', 'android.media.action.STILL_IMAGE_CAMERA_SECURE'], { timeout: 10000 });",
    mentoringNote:
      "Thanks for keeping the handler concise. Because this endpoint is public, passing user input through exec() exposes a shell-injection path. Let's switch to execFile() with an argv array (zero shell parsing) and await completion under the cameraBusy lock so errors surface cleanly.",
  },
];

export function PrReviewLab() {
  const [caseId, setCaseId] = useState<string>(PR_CASES[0]!.id);
  const [pickedLine, setPickedLine] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);

  const activeCase = PR_CASES.find((c) => c.id === caseId) ?? PR_CASES[0]!;
  const isCorrectPick = pickedLine === activeCase.bugLineIndex;

  function selectCase(nextId: string) {
    setCaseId(nextId);
    setPickedLine(null);
    setRevealed(false);
  }

  return (
    <section
      aria-label="Staff PR review sandbox"
      className="space-y-2.5 rounded-xl border border-emerald-500/35 bg-[#06080a] p-3 font-mono text-[10px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
            Staff PR Review Sandbox
          </p>
          <p className="text-[9px] text-[var(--text-muted)]">
            Click the suspect line in each diff, or reveal the mentoring review rubric
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRevealed((r) => !r)}
          className="cursor-pointer rounded border border-emerald-500/45 bg-emerald-500/10 px-2 py-1 text-[9.5px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
        >
          {revealed ? "Hide Review" : "Reveal Matej's Review"}
        </button>
      </div>

      <div className="flex flex-wrap gap-1" role="tablist" aria-label="PR diff cases">
        {PR_CASES.map((pr) => (
          <button
            key={pr.id}
            type="button"
            role="tab"
            aria-selected={pr.id === activeCase.id}
            onClick={() => selectCase(pr.id)}
            className={`cursor-pointer rounded border px-2 py-1 text-[9px] ${
              pr.id === activeCase.id
                ? "border-emerald-500/55 bg-emerald-500/15 font-semibold text-emerald-300"
                : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-muted)]"
            }`}
          >
            {pr.domain}
          </button>
        ))}
      </div>

      <div className="rounded-lg border border-[var(--border-hairline)] bg-[#0b0e12] p-2">
        <div className="mb-1.5 flex items-center justify-between gap-2 text-[9px] text-[var(--text-muted)]">
          <span className="font-semibold text-[var(--text-primary)]">{activeCase.title}</span>
          <span>tap a line to flag</span>
        </div>
        <div className="space-y-0.5 overflow-x-auto">
          {activeCase.diffLines.map((line, idx) => {
            const isPicked = pickedLine === idx;
            const isBug = idx === activeCase.bugLineIndex;
            const highlightClass =
              revealed && isBug
                ? "border-rose-500/50 bg-rose-500/15 text-rose-200"
                : isPicked
                  ? isBug
                    ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-200"
                    : "border-amber-500/50 bg-amber-500/15 text-amber-200"
                  : "border-transparent text-[var(--text-secondary)] hover:bg-white/[0.04]";
            return (
              <button
                key={`${activeCase.id}-${idx}`}
                type="button"
                onClick={() => {
                  setPickedLine(idx);
                  if (idx === activeCase.bugLineIndex) setRevealed(true);
                }}
                className={`block w-full cursor-pointer rounded border px-2 py-1 text-left whitespace-pre text-[9.5px] ${highlightClass}`}
              >
                {line}
              </button>
            );
          })}
        </div>
      </div>

      {pickedLine !== null && !revealed ? (
        <p className="text-[9.5px] text-amber-300">
          Close — that line isn&apos;t the primary production bug. Try another line or click &ldquo;Reveal Matej&apos;s Review&rdquo;.
        </p>
      ) : null}

      {revealed ? (
        <div className="space-y-2 rounded-lg border border-emerald-500/35 bg-[var(--bg-card)] p-2.5 text-[10px] leading-relaxed">
          <div className="flex items-center justify-between gap-2">
            <span className="rounded border border-rose-500/45 bg-rose-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-rose-300">
              {activeCase.severity}
            </span>
            {isCorrectPick ? (
              <span className="text-[9px] font-semibold text-emerald-400">
                ✓ Exact line flagged
              </span>
            ) : null}
          </div>
          <p className="text-[var(--text-secondary)]">
            <strong className="text-amber-300">Failure mode: </strong>
            {activeCase.failureMode}
          </p>
          <pre className="overflow-x-auto rounded border border-emerald-500/25 bg-emerald-500/[0.06] p-2 text-[9px] text-emerald-200">
            {activeCase.patch}
          </pre>
          <p className="border-t border-[var(--border-hairline)] pt-2 text-[var(--text-muted)]">
            <strong className="text-emerald-300">Ego-free mentoring comment: </strong>
            &ldquo;{activeCase.mentoringNote}&rdquo;
          </p>
        </div>
      ) : null}
    </section>
  );
}
