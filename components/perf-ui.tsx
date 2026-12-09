import Link from "next/link";
import { Info } from "lucide-react";

/** Score scale (owner 2026-12-09): ≥80 ดีเยี่ยม · 60–79 ดี · 50–59 พอใช้ · <50 ควรยกระดับ */
export function scoreColor(pct: number) {
  if (pct >= 80) return "#10b981";
  if (pct >= 60) return "#3b82f6";
  if (pct >= 50) return "#f59e0b";
  return "#ef4444";
}

export function scoreLabel(pct: number) {
  if (pct >= 80) return "ดีเยี่ยม";
  if (pct >= 60) return "ดี";
  if (pct >= 50) return "พอใช้";
  return "ควรยกระดับ";
}

export function ScoreRing({ score, size = 120, dark, decimals = 0 }: { score: number | null; size?: number; dark?: boolean; decimals?: number }) {
  const r = (size / 2) * 0.72;
  const circ = 2 * Math.PI * r;
  const dash = ((score ?? 0) / 100) * circ;
  const color = score !== null ? scoreColor(score) : "#e2e8f0";
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={score !== null ? `${Math.round(score)} คะแนน` : "ยังไม่มีคะแนน"}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={dark ? "#1e293b" : "#f1f5f9"} strokeWidth={size * 0.07} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={size * 0.07}
        strokeDasharray={`${dash} ${circ}`}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text x={size / 2} y={size / 2 - 4} textAnchor="middle" dominantBaseline="middle" fontSize={size * (decimals ? 0.19 : 0.22)} fontWeight="700" fill={score !== null ? (dark ? "#f8fafc" : "#0f172a") : "#94a3b8"}>
        {score !== null ? score.toFixed(decimals) : "—"}
      </text>
      {score !== null && (
        <text x={size / 2} y={size / 2 + size * 0.17} textAnchor="middle" fontSize={size * 0.1} fill="#94a3b8">
          {scoreLabel(score)}
        </text>
      )}
    </svg>
  );
}

export function PageHeader({ eyebrow, title, subtitle, right }: { eyebrow?: string; title: string; subtitle?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-ft-mid">{eyebrow}</p>}
        <h1 className="mt-1 text-2xl md:text-3xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function Notice({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "warn" }) {
  const c = tone === "warn" ? { bg: "#fff7ed", bd: "#fed7aa", fg: "#9a3412" } : { bg: "#f0f9ff", bd: "#bae6fd", fg: "#075985" };
  return (
    <div className="mb-5 flex items-start gap-2 rounded-xl px-4 py-3 text-sm" style={{ background: c.bg, border: `1px solid ${c.bd}`, color: c.fg }}>
      <Info className="mt-0.5 h-4 w-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

export function YearPicker({ year, basePath, extra }: { year: number; basePath: string; extra?: Record<string, string> }) {
  const now = new Date().getFullYear();
  const years = [now, now - 1];
  return (
    <div className="flex items-center gap-1 rounded-full border border-border bg-white p-1 text-sm">
      {years.map((y) => {
        const qs = new URLSearchParams({ ...(extra ?? {}), year: String(y) });
        return (
          <Link
            key={y}
            href={`${basePath}?${qs}`}
            className="rounded-full px-3 py-1"
            style={y === year ? { background: "rgba(255,88,45,.1)", color: "#d93f17", fontWeight: 500 } : { color: "#5f5a56" }}
          >
            {y}
          </Link>
        );
      })}
    </div>
  );
}

export function Bar({ pct, color }: { pct: number | null; color?: string }) {
  const p = Math.max(0, Math.min(100, (pct ?? 0) * 100));
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: "#f1f5f9" }}>
      <div className="h-full rounded-full" style={{ width: `${p}%`, background: color ?? (pct !== null ? scoreColor(p) : "#e2e8f0") }} />
    </div>
  );
}

export function parseYear(v: string | string[] | undefined): number {
  const n = Number(Array.isArray(v) ? v[0] : v);
  const now = new Date().getFullYear();
  return Number.isInteger(n) && n >= 2024 && n <= now ? n : now;
}

export const MANAGER_ROLES = ["admin", "executive", "supervisor"] as const;

export function DemoNotice({ demoOf, email }: { demoOf: string | null; email: string }) {
  if (!demoOf) return null;
  return (
    <div className="mb-4 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium" style={{ background: "#fef3c7", color: "#92400e" }}>
      โหมดเดโม · แสดงข้อมูลของ {email}
    </div>
  );
}
