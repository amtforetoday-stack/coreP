import Link from "next/link";

/** Pills to switch between closed rounds on the calibration / overview pages. */
export function CyclePicker({ base, current, cycles }: { base: string; current: string; cycles: { id: string; name: string }[] }) {
  if (cycles.length < 2) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {cycles.map((c) => (
        <Link
          key={c.id}
          href={`${base}/${c.id}`}
          className={`rounded-full border px-3 py-1 text-xs font-bold ${c.id === current ? "border-primary bg-primary text-white" : "border-border bg-surface text-text-secondary hover:border-primary/50"}`}
        >
          {c.name}
        </Link>
      ))}
    </div>
  );
}

/** Distribution of scores over the 5 bands, as horizontal bars (count + share). */
export function TierBars({ rows }: { rows: { label: string; color: string; n: number; compare?: number }[] }) {
  const total = rows.reduce((a, r) => a + r.n, 0) || 1;
  const max = Math.max(1, ...rows.map((r) => Math.max(r.n, r.compare ?? 0)));
  return (
    <ul className="space-y-1.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[9.5rem_1fr_4.5rem] items-center gap-2 text-xs">
          <span className="truncate">{r.label}</span>
          <span className="relative h-4 rounded bg-surface-muted">
            {r.compare != null && <span className="absolute inset-y-0 left-0 rounded border border-dashed border-text-secondary/50" style={{ width: `${(r.compare / max) * 100}%` }} />}
            <span className="absolute inset-y-0 left-0 rounded" style={{ width: `${(r.n / max) * 100}%`, background: r.color }} />
          </span>
          <span className="text-right tabular-nums">
            <strong>{r.n}</strong> <span className="text-text-secondary">· {Math.round((r.n / total) * 100)}%</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
