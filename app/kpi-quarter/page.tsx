import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarClock, Lock, LockOpen, Target } from "lucide-react";
import { getSession } from "@/lib/auth";
import { loadQuarter } from "@/lib/kpi-quarter";
import {
  currentQuarter,
  formatLockAt,
  isQuarterLocked,
  quarterLockAt,
  type Quarter,
} from "@/lib/kpi-quarter-rules";
import { Badge } from "@/components/ui";
import { QuarterKpiGrid } from "@/components/quarter-kpi-grid";

export const dynamic = "force-dynamic";

export default async function KpiQuarterPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; q?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "admin" && session.role !== "executive") redirect("/my-performance");

  const sp = await searchParams;
  const cur = currentQuarter();
  const year = Number(sp.year) || cur.year;
  const q = ([1, 2, 3, 4].includes(Number(sp.q)) ? Number(sp.q) : cur.q) as Quarter;

  const data = await loadQuarter(year, q);
  const lockAt = quarterLockAt(year, q);
  const locked = isQuarterLocked(year, q);

  const prev = q === 1 ? { year: year - 1, q: 4 } : { year, q: q - 1 };
  const next = q === 4 ? { year: year + 1, q: 1 } : { year, q: q + 1 };

  return (
    <div>
      <section className="relative border-b border-border overflow-hidden">
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.07]"
          style={{ background: "radial-gradient(800px circle at 20% 0%, #ff582d 0%, transparent 60%)" }}
        />
        <div className="relative mx-auto max-w-[1600px] px-6 py-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl ft-gradient text-white">
                <Target className="h-6 w-6" />
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-ft-mid">KPI รายไตรมาส · รายคน</p>
                <h1 className="mt-1 text-3xl font-medium tracking-tight">
                  ปรับ KPI <span className="ft-gradient-text font-semibold">Q{q} / {year}</span>
                </h1>
                <p className="mt-1 text-sm text-muted">
                  แก้ได้ถึงวันที่ 10 เดือนแรกของไตรมาส เวลา 18:30 · หลังจากนั้นเปลี่ยนกลางไตรมาสได้แต่ต้องใส่เหตุผล และถูกบันทึกทุกครั้ง
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/kpi-quarter?year=${prev.year}&q=${prev.q}`} className="ft-focus rounded-full border border-border bg-white px-3 py-1.5 text-sm hover:border-border-strong">
                ← Q{prev.q}/{prev.year}
              </Link>
              <Link href={`/kpi-quarter?year=${next.year}&q=${next.q}`} className="ft-focus rounded-full border border-border bg-white px-3 py-1.5 text-sm hover:border-border-strong">
                Q{next.q}/{next.year} →
              </Link>
              {locked ? (
                <Badge tone="warning"><Lock className="h-3 w-3" /> ล็อกแล้ว ({formatLockAt(lockAt)})</Badge>
              ) : (
                <Badge tone="success"><LockOpen className="h-3 w-3" /> แก้ได้ถึง {formatLockAt(lockAt)}</Badge>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1600px] px-6 py-8 space-y-8">
        <QuarterKpiGrid
          months={data.months}
          employees={data.employees}
          values={data.values}
          locked={locked}
        />

        <section className="rounded-2xl border border-border bg-white">
          <div className="flex items-center gap-2 border-b border-border px-4 py-3 text-sm font-medium">
            <CalendarClock className="h-4 w-4 text-muted" /> ประวัติการแก้ KPI ไตรมาสนี้
          </div>
          {data.changes.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted">ยังไม่มีการแก้</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-surface-muted text-left text-[11px] uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-4 py-2">เวลา</th><th className="px-4 py-2">พนักงาน</th><th className="px-4 py-2">Topic</th>
                    <th className="px-4 py-2">เดือน</th><th className="px-4 py-2 text-right">เดิม</th><th className="px-4 py-2 text-right">ใหม่</th>
                    <th className="px-4 py-2">โดย</th><th className="px-4 py-2">เหตุผล</th>
                  </tr>
                </thead>
                <tbody>
                  {data.changes.map((c) => (
                    <tr key={c.id} className="border-t border-border">
                      <td className="px-4 py-2 whitespace-nowrap">{c.changed_at}</td>
                      <td className="px-4 py-2">{c.employee_name}</td>
                      <td className="px-4 py-2">{c.topic}</td>
                      <td className="px-4 py-2">{c.month_key}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{c.old_value ?? "–"}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{c.new_value ?? "–"}</td>
                      <td className="px-4 py-2">{c.changed_by.split("@")[0]}</td>
                      <td className="px-4 py-2">
                        {c.after_lock && <Badge tone="warning">กลางไตรมาส</Badge>} {c.reason ?? ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
