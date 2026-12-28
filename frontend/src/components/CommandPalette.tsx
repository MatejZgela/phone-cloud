import { useEffect, useMemo, useRef, useState } from "react";
import { BOOKING_URL, PROFILE, SITE_URL } from "../data/profile";
import { PROJECTS } from "../data/projects";
import { ROLE_LENSES } from "../lib/roleLens";
import { useOsStore } from "../stores/useOsStore";
import { useTelemetryStore } from "../stores/useTelemetryStore";
import { SearchIcon } from "./Icons";

interface PaletteItem {
  readonly id: string;
  readonly group: string;
  readonly label: string;
  readonly hint: string;
  readonly keywords: string;
  readonly run: () => void;
}

export function CommandPalette() {
  const open = useOsStore((s) => s.commandPaletteOpen);
  const setOpen = useOsStore((s) => s.setCommandPaletteOpen);
  const openApp = useOsStore((s) => s.openApp);
  const openLab = useOsStore((s) => s.openLab);
  const setRoleLens = useOsStore((s) => s.setRoleLens);
  const toggleWireXray = useOsStore((s) => s.toggleWireXray);
  const failoverDrill = useTelemetryStore((s) => s.failoverDrill);

  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastFocusRef = useRef<HTMLElement | null>(null);

  const items = useMemo<PaletteItem[]>(() => {
    const list: PaletteItem[] = [
      {
        id: "act-ping",
        group: "Actions",
        label: "Ping Matej's Desk (Pop-up Camera)",
        hint: "Actuator",
        keywords: "camera ping desk mi9t motor",
        run: () => openApp("actuator"),
      },
      {
        id: "act-cv",
        group: "Actions",
        label: "Download CV (PDF)",
        hint: "PDF",
        keywords: "resume cv download pdf",
        run: () => {
          const a = document.createElement("a");
          a.href = PROFILE.cvPath;
          a.download = PROFILE.cvDownloadName;
          a.click();
        },
      },
      {
        id: "act-copy-email",
        group: "Actions",
        label: "Copy Email (mat.zgela@gmail.com)",
        hint: "Clipboard",
        keywords: "email contact mail copy",
        run: () => {
          void navigator.clipboard?.writeText("mat.zgela@gmail.com");
        },
      },
      {
        id: "act-xray",
        group: "Power",
        label: "Toggle Live Network Inspector (Wire X-Ray)",
        hint: "Ctrl+Shift+X",
        keywords: "xray inspector debug sse server timing probe",
        run: () => toggleWireXray(),
      },
      {
        id: "act-print",
        group: "Actions",
        label: "Print 1-Page Executive Brief",
        hint: "Ctrl+P",
        keywords: "print pdf dossier brief summary",
        run: () => window.print(),
      },
      {
        id: "act-chaos",
        group: "Power",
        label: failoverDrill
          ? "Reconnect to Live Mi 9T Origin"
          : "Edge Failover Chaos Drill",
        hint: "Cloudflare",
        keywords: "failover chaos drill offline cloudflare mirror",
        run: () => {
          if (failoverDrill) {
            window.location.href = `${window.location.pathname}#architecture`;
          } else {
            openApp("architecture");
          }
        },
      },
    ];

    if (BOOKING_URL) {
      list.unshift({
        id: "act-book",
        group: "Actions",
        label: "Book 15-Min Intro Call",
        hint: "Cal.com",
        keywords: "book call calendar intro interview schedule",
        run: () => window.open(BOOKING_URL, "_blank", "noreferrer"),
      });
    }

    for (const lens of ROLE_LENSES) {
      list.push({
        id: `lens-${lens.id}`,
        group: "Role Lenses",
        label: `Lens: ${lens.label}`,
        hint: `?lens=${lens.id}`,
        keywords: `lens filter role ${lens.id} ${lens.label}`,
        run: () => {
          setRoleLens(lens.id);
          openApp("projects");
        },
      });
    }

    for (const project of PROJECTS) {
      list.push({
        id: `proj-${project.id}`,
        group: "Case Studies",
        label: project.name,
        hint: project.featured ? "Flagship" : project.year,
        keywords: `${project.name} ${project.category} ${project.stack.join(" ")}`,
        run: () => openApp("projects", { itemId: project.id }),
      });
    }

    list.push(
      {
        id: "lab-cognism",
        group: "Live Labs",
        label: "Cognism Strangler-Fig & 48-Cell Render Lab",
        hint: "Cognism",
        keywords: "cognism adapter strangler fig primeng kendo ng-zorro signals profiler lab",
        run: () => openLab("cognism-adapter", "cognism-architecture"),
      },
      {
        id: "lab-pr-review",
        group: "Live Labs",
        label: "Staff PR Review Sandbox (3 Real Diffs)",
        hint: "Mentoring",
        keywords: "pr review code mentoring rxjs zustand security lab",
        run: () => openLab("pr-review", "cognism"),
      },
      {
        id: "lab-webcrypto",
        group: "Live Labs",
        label: "5 MB WebCrypto AES-GCM Worker Lab",
        hint: "Client Portal AI",
        keywords: "crypto aes gcm worker webcrypto lab encrypt",
        run: () => openLab("webcrypto", "client-portal-ai"),
      },
      {
        id: "lab-raycasting",
        group: "Live Labs",
        label: "Ray-Casting Geofence & Offline WAL Lab",
        hint: "CrewSignum",
        keywords: "geofence polygon ray casting offline wal lab",
        run: () => openLab("raycasting", "crewsignum"),
      },
      {
        id: "nav-telemetry",
        group: "Navigate",
        label: "Telemetry Oscilloscope & 7d History",
        hint: "Live",
        keywords: "telemetry cpu ram battery temp history boot",
        run: () => openApp("telemetry"),
      },
      {
        id: "nav-arch",
        group: "Navigate",
        label: "Architecture & 6 Tradeoffs",
        hint: "4 Nodes",
        keywords: "architecture tunnel runit sqlite camera",
        run: () => openApp("architecture"),
      },
      {
        id: "nav-exp",
        group: "Navigate",
        label: "Experience (Cognism, In2, Algebra, MSc)",
        hint: "4+ Yrs",
        keywords: "experience cognism in2 algebra msc career",
        run: () => openApp("experience", { itemId: "cognism" }),
      },
      {
        id: "ext-copy-url",
        group: "Actions",
        label: "Copy Portfolio URL",
        hint: SITE_URL.replace("https://", ""),
        keywords: "copy url share link",
        run: () => {
          void navigator.clipboard?.writeText(window.location.href);
        },
      },
    );

    return list;
  }, [failoverDrill, openApp, openLab, setRoleLens, toggleWireXray]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q),
    );
  }, [items, query]);

  useEffect(() => {
    if (open) {
      lastFocusRef.current = document.activeElement as HTMLElement | null;
      setQuery("");
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    } else if (lastFocusRef.current) {
      lastFocusRef.current.focus?.();
      lastFocusRef.current = null;
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  function runItem(item: PaletteItem | undefined) {
    if (!item) return;
    setOpen(false);
    item.run();
  }

  const activeId = filtered[activeIndex] ? `cmd-opt-${filtered[activeIndex].id}` : undefined;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-3 pt-16 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] shadow-2xl"
      >
        <div className="flex items-center gap-2 border-b border-[var(--border-hairline)] px-3 py-2.5">
          <SearchIcon className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="command-palette-listbox"
            aria-activedescendant={activeId}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                setOpen(false);
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((prev) => Math.min(filtered.length - 1, prev + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((prev) => Math.max(0, prev - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                runItem(filtered[activeIndex]);
              }
            }}
            placeholder="Jump to case study, action, lens, lab, or X-Ray…"
            className="w-full bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--text-muted)]">
            Esc
          </kbd>
        </div>

        <ul
          id="command-palette-listbox"
          role="listbox"
          className="os-scroll-hidden max-h-72 p-1.5"
        >
          {filtered.length === 0 ? (
            <li className="px-3 py-4 text-center font-mono text-[11px] text-[var(--text-muted)]">
              No matching commands
            </li>
          ) : (
            filtered.map((item, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <li
                  key={item.id}
                  id={`cmd-opt-${item.id}`}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => runItem(item)}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition-colors ${
                    isSelected
                      ? "bg-emerald-500/15 text-[var(--text-primary)]"
                      : "text-[var(--text-secondary)] hover:bg-white/[0.04]"
                  }`}
                >
                  <div className="min-w-0 truncate">
                    <span className="mr-2 font-mono text-[9px] uppercase tracking-wider text-[var(--text-muted)]">
                      {item.group}
                    </span>
                    <span className="font-medium">{item.label}</span>
                  </div>
                  <span className="shrink-0 font-mono text-[9.5px] text-emerald-400/90">
                    {item.hint}
                  </span>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}
