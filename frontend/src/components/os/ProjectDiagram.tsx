import type { ProjectDiagramSpec } from "../../data/projects";

interface ProjectDiagramProps {
  diagram: ProjectDiagramSpec;
}

function nodeToneClass(tone: "emerald" | "amber" | "neutral" = "neutral"): string {
  switch (tone) {
    case "emerald":
      return "border-emerald-500/40 bg-emerald-500/10";
    case "amber":
      return "border-amber-500/45 bg-amber-500/10";
    case "neutral":
      return "border-[var(--border-hairline)] bg-[var(--bg-card)]";
  }
}

function nodeLabelClass(tone: "emerald" | "amber" | "neutral" = "neutral"): string {
  switch (tone) {
    case "emerald":
      return "text-emerald-300";
    case "amber":
      return "text-amber-300";
    case "neutral":
      return "text-[var(--text-primary)]";
  }
}

export function ProjectDiagram({ diagram }: ProjectDiagramProps) {
  return (
    <figure
      aria-label={`Architecture diagram: ${diagram.title}`}
      className="rounded-lg border border-[var(--border-hairline)] bg-[#06080a] p-2.5"
    >
      <figcaption className="mb-2 flex items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-wider">
        <span className="text-[var(--text-muted)]">{diagram.title}</span>
        <span className="shrink-0 rounded border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 text-[8px] font-semibold text-amber-300">
          Redacted
        </span>
      </figcaption>

      <p className="mb-2 rounded border border-emerald-500/30 bg-emerald-500/[0.06] px-2 py-1 font-mono text-[8.5px] uppercase tracking-wider text-emerald-300">
        {diagram.boundaryLabel}
      </p>

      <div className="space-y-0">
        {diagram.nodes.map((node, index) => (
          <div key={node.label}>
            <div
              className={`rounded border px-2 py-1.5 font-mono ${nodeToneClass(node.tone)}`}
            >
              <div className="flex items-center gap-1.5">
                <span className="text-[8.5px] text-[var(--text-muted)]">
                  0{index + 1}
                </span>
                <span className={`text-[9.5px] font-semibold ${nodeLabelClass(node.tone)}`}>
                  {node.label}
                </span>
              </div>
              <p className="mt-0.5 pl-4 text-[8.5px] leading-snug text-[var(--text-muted)]">
                {node.sublabel}
              </p>
            </div>
            {index < diagram.nodes.length - 1 ? (
              <div
                aria-hidden="true"
                className="mx-auto h-2 w-[1px] bg-emerald-500/45"
              />
            ) : null}
          </div>
        ))}
      </div>
    </figure>
  );
}
