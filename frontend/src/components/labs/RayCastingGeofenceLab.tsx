import { useRef, useState } from "react";
import { SITE_POLYGON, evaluateRayCast, type Point } from "../../lib/rayCast";

interface QueuedPunch {
  readonly id: number;
  readonly time: string;
  readonly inside: boolean;
  readonly synced: boolean;
}

let nextPunchId = 1;

export function RayCastingGeofenceLab() {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [pin, setPin] = useState<Point>({ x: 76, y: 58 });
  const [offline, setOffline] = useState(false);
  const [queue, setQueue] = useState<QueuedPunch[]>([]);
  const [dragging, setDragging] = useState(false);

  const { inside, intersections } = evaluateRayCast(pin);
  const polyPoints = SITE_POLYGON.map((p) => `${p.x},${p.y}`).join(" ");

  function movePinFromPointer(clientX: number, clientY: number) {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const x = Math.round(
      Math.min(272, Math.max(8, ((clientX - rect.left) / rect.width) * 280)),
    );
    const y = Math.round(
      Math.min(152, Math.max(8, ((clientY - rect.top) / rect.height) * 160)),
    );
    setPin({ x, y });
  }

  function handleClockIn() {
    const time = new Date().toISOString().slice(11, 19);
    const entry: QueuedPunch = {
      id: nextPunchId++,
      time,
      inside,
      synced: !offline,
    };
    setQueue((prev) => [entry, ...prev].slice(0, 6));
  }

  function toggleOffline() {
    setOffline((wasOffline) => {
      const nextOffline = !wasOffline;
      if (!nextOffline) {
        // Atomic flush of queued WAL entries on reconnect
        setQueue((prev) => prev.map((item) => ({ ...item, synced: true })));
      }
      return nextOffline;
    });
  }

  const pendingCount = queue.filter((q) => !q.synced).length;

  return (
    <section
      aria-label="Interactive Ray-Casting geofence and offline WAL lab"
      className="rounded-xl border border-emerald-500/35 bg-[#06080a] p-3 font-mono text-[10.5px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
            Live Proof · Concave Ray-Casting &amp; WAL Queue
          </p>
          <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
            Drag or arrow-nudge the worker GPS pin across the concave site polygon.
          </p>
        </div>
        <span
          aria-live="polite"
          className={`rounded border px-2 py-0.5 text-[9.5px] font-semibold ${
            inside
              ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
              : "border-amber-500/50 bg-amber-500/15 text-amber-300"
          }`}
        >
          {inside ? `INSIDE (${intersections.length} odd)` : `OUTSIDE (${intersections.length} even)`}
        </span>
      </div>

      <svg
        ref={svgRef}
        viewBox="0 0 280 160"
        tabIndex={0}
        aria-label="Job site geofence polygon canvas. Use arrow keys to move worker marker."
        onPointerDown={(e) => {
          setDragging(true);
          e.currentTarget.setPointerCapture?.(e.pointerId);
          movePinFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (dragging) movePinFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={() => setDragging(false)}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 12 : 5;
          if (e.key === "ArrowRight") setPin((p) => ({ ...p, x: Math.min(272, p.x + step) }));
          else if (e.key === "ArrowLeft") setPin((p) => ({ ...p, x: Math.max(8, p.x - step) }));
          else if (e.key === "ArrowDown") setPin((p) => ({ ...p, y: Math.min(152, p.y + step) }));
          else if (e.key === "ArrowUp") setPin((p) => ({ ...p, y: Math.max(8, p.y - step) }));
        }}
        className="mt-2.5 h-40 w-full cursor-crosshair touch-none rounded-lg border border-[var(--border-hairline)] bg-[#0a0e12]"
      >
        <polygon
          points={polyPoints}
          fill={inside ? "rgba(16,185,129,0.14)" : "rgba(217,147,53,0.08)"}
          stroke={inside ? "#10b981" : "#d99335"}
          strokeWidth="1.5"
        />
        {/* Horizontal test ray to +infinity */}
        <line
          x1={pin.x}
          y1={pin.y}
          x2={278}
          y2={pin.y}
          stroke="#94a3b8"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        {intersections.map((hit, idx) => (
          <circle
            key={`${hit.x}-${hit.y}-${idx}`}
            cx={hit.x}
            cy={hit.y}
            r="3.2"
            fill="#f59e0b"
            stroke="#06080a"
            strokeWidth="1"
          />
        ))}
        <circle
          cx={pin.x}
          cy={pin.y}
          r="6"
          fill={inside ? "#10b981" : "#f43f5e"}
          stroke="#ffffff"
          strokeWidth="1.5"
        />
      </svg>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px]">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setPin({ x: 76, y: 58 })}
            className="cursor-pointer rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1 text-[9.5px] text-[var(--text-secondary)] hover:border-white/25"
          >
            Inside Preset
          </button>
          <button
            type="button"
            onClick={() => setPin({ x: 126, y: 108 })}
            className="cursor-pointer rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1 text-[9.5px] text-[var(--text-secondary)] hover:border-white/25"
          >
            Notch (Outside)
          </button>
        </div>
        <span className="tabular-nums text-[9.5px] text-[var(--text-muted)]">
          x={pin.x}, y={pin.y}
        </span>
      </div>

      {/* Offline WAL Sync Queue */}
      <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[var(--border-hairline)] pt-2">
        <button
          type="button"
          onClick={handleClockIn}
          className="cursor-pointer rounded-md bg-emerald-600 px-2.5 py-1.5 text-[10px] font-semibold text-white hover:bg-emerald-500"
        >
          Clock In ({inside ? "ON-SITE" : "OFF-SITE"})
        </button>
        <button
          type="button"
          aria-pressed={offline}
          onClick={toggleOffline}
          className={`cursor-pointer rounded-md border px-2.5 py-1.5 text-[10px] font-semibold ${
            offline
              ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
              : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)]"
          }`}
        >
          {offline ? `Offline (Queued: ${pendingCount}) · Reconnect` : "Simulate Cell Drop"}
        </button>
      </div>

      {queue.length > 0 ? (
        <ul className="mt-2 space-y-1 text-[9.5px] tabular-nums">
          {queue.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between rounded border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2 py-1"
            >
              <span className="text-[var(--text-secondary)]">
                #{item.id} · {item.time} · {item.inside ? "INSIDE" : "OUTSIDE"}
              </span>
              <span className={item.synced ? "text-emerald-400" : "text-amber-400"}>
                {item.synced ? "SYNCED 201" : "WAL QUEUED"}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
