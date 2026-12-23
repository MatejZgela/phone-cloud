import { PROFILE } from "../data/profile";
import { PROJECTS } from "../data/projects";
import { EXPERIENCE } from "../data/profile";

export function PrintDossier() {
  const flagships = PROJECTS.filter((p) => p.featured);
  return (
    <article
      aria-label="Printable engineering brief"
      className="hidden print:block bg-white p-8 text-neutral-900"
    >
      <div className="border-b border-neutral-300 pb-4">
        <div className="flex items-baseline justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{PROFILE.name}</h1>
            <p className="text-sm font-medium text-neutral-700">{PROFILE.role}</p>
            <p className="mt-1 font-mono text-xs text-neutral-600">
              {PROFILE.primaryStack}
            </p>
          </div>
          <div className="text-right font-mono text-xs text-neutral-600">
            <p>{PROFILE.location} (CET)</p>
            <p>EU, UK, US &amp; Global Remote</p>
            <p>mat.zgela@gmail.com</p>
            <p>matejzgela.from.hr</p>
          </div>
        </div>
      </div>

      <section className="mt-4">
        <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-neutral-500">
          Summary
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-neutral-800">
          {PROFILE.summary}
        </p>
      </section>

      <section className="mt-4">
        <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-neutral-500">
          Experience
        </h2>
        <div className="mt-2 space-y-2.5">
          {EXPERIENCE.map((item) => (
            <div key={item.id} className="text-xs">
              <div className="flex items-baseline justify-between font-semibold">
                <span>
                  {item.organization} — {item.role}
                </span>
                <span className="font-mono text-[11px] font-normal text-neutral-600">
                  {item.period}
                </span>
              </div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-neutral-700">
                {item.outcomes.slice(0, 3).map((outcome) => (
                  <li key={outcome}>{outcome}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-4">
        <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-neutral-500">
          Flagship Case Studies
        </h2>
        <div className="mt-2 grid grid-cols-1 gap-2">
          {flagships.map((project) => (
            <div key={project.id} className="border border-neutral-200 p-2.5 text-xs">
              <div className="flex items-baseline justify-between">
                <span className="font-semibold">{project.name}</span>
                <span className="font-mono text-[10px] text-neutral-500">
                  {project.year} · {project.roleScope}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-neutral-700">{project.tagline}</p>
              <p className="mt-0.5 font-mono text-[10px] text-neutral-500">
                {project.stack.join(" · ")}
              </p>
            </div>
          ))}
        </div>
      </section>

      <footer className="mt-5 border-t border-neutral-300 pt-2 font-mono text-[10px] text-neutral-500">
        Live bare-metal host: Xiaomi Mi 9T (Snapdragon 730, Android 17, Node 22) ·
        GitHub: github.com/MatejZgela · LinkedIn: linkedin.com/in/matej-zgela
      </footer>
    </article>
  );
}
