import { EXPERIENCE } from "../data/profile";

export function ExperienceSection() {
  return (
    <section
      id="experience"
      aria-labelledby="experience-heading"
      className="border-b border-[var(--border-hairline)] py-12 sm:py-16"
    >
      <div className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6">
        <div className="space-y-2 max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-wider text-emerald-500">
            Background
          </p>
          <h2
            id="experience-heading"
            className="text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl"
          >
            Experience &amp; Education
          </h2>
          <p className="text-sm leading-relaxed text-[var(--text-muted)]">
            Frontend architecture leadership, component library systems, university lecturing, and
            automated quality engineering.
          </p>
        </div>

        <div className="divide-y divide-[var(--border-hairline)] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)]">
          {EXPERIENCE.map((item) => (
            <article key={item.id} className="grid gap-4 p-5 sm:grid-cols-12 sm:p-6">
              <div className="space-y-1 sm:col-span-4">
                <p className="font-mono text-[11px] text-emerald-500">{item.period}</p>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">{item.role}</h3>
                <p className="text-xs text-[var(--text-muted)]">
                  {item.organization} · {item.location}
                </p>
              </div>

              <div className="space-y-2.5 sm:col-span-8">
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {item.summary}
                </p>
                <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                  {item.outcomes.map((outcome) => (
                    <li key={outcome} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--text-muted)]" />
                      <span>{outcome}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
