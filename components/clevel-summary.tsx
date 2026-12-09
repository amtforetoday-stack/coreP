import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { getClevelPerformance } from "@/lib/clevel";
import { SectionHeading } from "@/components/ui";

const M = (v: number) => `${(v / 1_000_000).toLocaleString("th-TH", { maximumFractionDigits: 1 })}M`;
const nick = (n: string) => n.match(/\((.+?)\)/)?.[1] ?? n.split(" ")[0];
const tone = (ok: boolean | null) => (ok === null ? "bg-slate-100 text-slate-600" : ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700");

/** C-Level bonus summary for the CLVL dashboard — same numbers as /clevel-performance (live). */
export async function ClevelSummary({ year }: { year: number }) {
  const r = await getClevelPerformance(year);
  const st = r.settings;
  if (!st) return null;
  const revOk = r.salesTotal >= st.revenueMin;
  const gmOk = st.gmActual === null ? null : st.gmActual >= st.gmMin;
  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <SectionHeading eyebrow="C-Level" title={`สรุปเกณฑ์ Bonus C-Level ${year}`} subtitle="ต้องผ่านครบ 3 ข้อ · ตามประกาศ 29 มิ.ย. 2026" />
        <Link href={`/clevel-performance?year=${year}`} className="inline-flex items-center gap-1 text-sm font-medium text-[#c85200] hover:underline">
          ดูรายละเอียด <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className={`rounded-xl px-4 py-3 ${tone(revOk)}`}>
          <p className="text-xs font-medium">1. รายได้ ≥ {M(st.revenueMin)}</p>
          <p className="mt-0.5 text-xl font-semibold">{M(r.salesTotal)}</p>
          <p className="text-xs opacity-80">{revOk ? "ผ่าน" : `ขาดอีก ${M(st.revenueMin - r.salesTotal)}`} · PEAK ก่อน VAT</p>
        </div>
        <div className={`rounded-xl px-4 py-3 ${tone(gmOk)}`}>
          <p className="text-xs font-medium">2. กำไรขั้นต้น ≥ {st.gmMin}%</p>
          <p className="mt-0.5 text-xl font-semibold">{st.gmActual === null ? "ยังไม่มีตัวเลข" : `${st.gmActual}%`}</p>
          <p className="truncate text-xs opacity-80">{st.gmAsOf ?? "แอดมินกรอกจากงบกำไรขาดทุน"}</p>
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {r.rows.map((c) => {
          const coreOk = c.teamScore != null && c.teamScore >= st.teamMin;
          const status = c.status === "bonus" ? ["ได้ Bonus", "bg-emerald-50 text-emerald-700"] : c.status === "pending" ? ["รอตัวเลข", "bg-slate-100 text-slate-600"] : ["ยังไม่ผ่าน", "bg-rose-50 text-rose-700"];
          return (
            <Link key={c.id} href={`/clevel-performance?year=${year}`} className="ft-card ft-card-interactive p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">{nick(c.name)}</p>
                  <p className="truncate text-xs text-muted">{c.title ?? "C-Level"}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${status[1]}`}>{status[0]}</span>
              </div>
              <p className="mt-4 text-[11px] font-medium uppercase tracking-wider text-muted-soft">3. Core ทีมที่ดูแล ≥ {st.teamMin}%</p>
              <p className={`mt-0.5 text-2xl font-semibold ${coreOk ? "text-emerald-600" : "text-rose-600"}`}>{c.teamScore == null ? "—" : `${c.teamScore.toFixed(1)}%`}</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#f1f5f9]">
                <div className={`h-full rounded-full ${coreOk ? "bg-emerald-500" : "bg-[#ff582d]"}`} style={{ width: `${Math.min(100, c.teamScore ?? 0)}%` }} />
              </div>
              {c.fails.length > 0 && <p className="mt-3 text-xs text-muted">{c.fails.join(" · ")}</p>}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
