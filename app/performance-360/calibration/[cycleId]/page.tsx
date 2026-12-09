import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CheckCircle2, LockOpen, PieChart, Scale } from "lucide-react";
import { getSql } from "@/lib/pg";
import { DemoNotice, Notice } from "@/components/perf-ui";
import { ReviewShell } from "@/components/reviews/shell";
import { CyclePicker, TierBars } from "@/components/reviews/cycle-picker";
import { CalibrationTable, type CalibrationRow } from "@/components/reviews/calibration-table";
import { confirmCalibration, reopenCalibration } from "@/app/performance-360/actions";
import { closedCycles, finalScores, tierOf, TIERS } from "@/lib/review-results";
import { getScheduleCycle, thaiDate } from "@/lib/review-steps";
import { peopleByIds, realAccess, requireViewer } from "@/lib/review-360";
import { levelLabel } from "@/lib/job-profile";
import type { ReviewType } from "@/lib/review-constants";

export const metadata = { title: "Calibration · Performance 360" };
export const dynamic = "force-dynamic";

/** HR + C-Level set each person's final score (with a reason) before results are released. */
export default async function CalibrationPage(props: { params: Promise<{ cycleId: string }> }) {
  const { cycleId } = await props.params;
  const viewer = await requireViewer();
  if (!(await realAccess()).calibrator) redirect("/performance-360");
  const cycle = await getScheduleCycle(cycleId);
  if (!cycle) notFound();
  const sql = getSql();
  const [cycles, scores] = await Promise.all([closedCycles(), finalScores(cycleId)]);

  const shell = (children: React.ReactNode) => (
    <ReviewShell title={`Calibration · ${cycle.name}`} subtitle="HR + C-Level ปรับคะแนนสุดท้ายรายคน ก่อนประกาศผล" wide>
      <DemoNotice demoOf={viewer.demoOf} email={viewer.email} />
      <CyclePicker base="/performance-360/calibration" current={cycleId} cycles={cycles} />
      {children}
    </ReviewShell>
  );
  if (cycle.status !== "closed") return shell(<Notice tone="warn">Calibration ทำได้หลังปิดรับแบบประเมิน (ขั้น “ปิดรับ · Calibration”)</Notice>);

  const ids = scores.map((s) => s.subject_id);
  const [people, emps, sub] = await Promise.all([
    peopleByIds(ids),
    sql<{ id: number; job_level: string | null; supervisor: string | null }[]>`
      SELECT e.id::int, e.job_level, s.name AS supervisor FROM employees e LEFT JOIN employees s ON s.id = e.review_manager_id AND s.id <> e.id
      WHERE e.id = ANY(${ids}::bigint[])`,
    sql<{ subject_id: number; review_type: ReviewType; n: number }[]>`
      SELECT subject_id::int, review_type::text, count(*)::int AS n FROM review_assignments
      WHERE cycle_id = ${cycleId} AND submitted_at IS NOT NULL GROUP BY 1, 2`,
  ]);
  const empBy = new Map(emps.map((e) => [e.id, e]));
  const subBy = new Map<number, Partial<Record<ReviewType, number>>>();
  for (const r of sub) subBy.set(r.subject_id, { ...(subBy.get(r.subject_id) ?? {}), [r.review_type]: r.n });

  const rows: CalibrationRow[] = scores
    .map((s) => {
      const p = people.get(s.subject_id);
      return {
        id: s.subject_id,
        name: p?.name ?? "Unknown",
        team: p?.team_name ?? "—",
        title: p?.job_title ?? "",
        level: levelLabel(empBy.get(s.subject_id)?.job_level),
        supervisor: empBy.get(s.subject_id)?.supervisor ?? "—",
        raw: s.raw,
        final: s.final,
        calibrated: s.calibrated,
        reason: s.reason,
        by: s.updated_by,
        perType: s.per_review_type,
        submitted: subBy.get(s.subject_id) ?? {},
      };
    })
    .sort((a, b) => a.team.localeCompare(b.team, "th") || (b.final ?? 0) - (a.final ?? 0));

  const count = (pick: (r: CalibrationRow) => number | null) =>
    TIERS.map((t) => ({ label: t.label, color: t.color, n: rows.filter((r) => pick(r) != null && tierOf(pick(r)!).key === t.key).length }));
  const rawDist = count((r) => r.raw);
  const finalDist = count((r) => r.final).map((d, i) => ({ ...d, compare: rawDist[i].n }));
  const avg = (xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => x != null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const changed = rows.filter((r) => r.calibrated).length;
  const locked = !!cycle.calibrated_at;
  const released = !!cycle.results_released_at;
  const canEdit = !viewer.demoOf && !locked && !released;

  return shell(
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="คนในรอบ" value={String(rows.length)} />
        <Stat label="คะแนนเฉลี่ย (ก่อน → หลัง)" value={`${avg(rows.map((r) => r.raw))?.toFixed(2) ?? "—"} → ${avg(rows.map((r) => r.final))?.toFixed(2) ?? "—"}`} />
        <Stat label="ปรับคะแนนแล้ว" value={`${changed} คน`} />
        <Stat label="ประกาศผล" value={thaiDate(cycle.result_on)} />
      </div>

      <div className="rounded-2xl border border-border bg-surface p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-2 text-sm font-bold">
            <Scale size={16} className="text-primary" /> การกระจายคะแนนหลัง Calibration
          </h2>
          <Link href={`/performance-360/overview/${cycleId}`} className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline">
            <PieChart size={13} /> ภาพรวมบริษัทแบบเต็ม
          </Link>
        </div>
        <TierBars rows={finalDist} />
        <p className="mt-2 text-[11px] text-text-secondary">แท่งสี = หลัง Calibration · กรอบเส้นประ = ก่อนปรับ</p>
      </div>

      <div className={`flex flex-wrap items-center gap-3 rounded-2xl border p-4 ${locked ? "border-green-200 bg-green-50" : "border-amber-200 bg-amber-50"}`}>
        {locked ? <CheckCircle2 size={18} className="text-green-700" /> : <Scale size={18} className="text-amber-700" />}
        <div className="min-w-0 flex-1 text-xs">
          {released ? (
            <p className="text-sm font-bold text-green-900">ประกาศผลแล้ว — คะแนนนี้ส่งเข้า HR.foretoday.asia แล้ว แก้ไม่ได้</p>
          ) : locked ? (
            <>
              <p className="text-sm font-bold text-green-900">ยืนยันผล Calibration แล้ว</p>
              <p className="text-green-900/80">โดย {cycle.calibrated_by} · HR กด “ส่ง” ขั้นประกาศผลในหน้าจัดการรอบ (กำหนด {thaiDate(cycle.result_on)}) — ผลจะอัปเดตเข้า HR ด้วย</p>
            </>
          ) : (
            <>
              <p className="text-sm font-bold text-amber-900">ยังไม่ได้ยืนยันผล — ประกาศผลไม่ได้จนกว่าจะยืนยัน</p>
              <p className="text-amber-900/80">ปรับคะแนนรายคนด้านล่าง (ต้องใส่เหตุผล) แล้วกดยืนยันหลังประชุม Calibration</p>
            </>
          )}
        </div>
        {!viewer.demoOf && !released && (
          <form action={locked ? reopenCalibration : confirmCalibration}>
            <input type="hidden" name="id" value={cycleId} />
            <button className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold ${locked ? "border border-border bg-white text-text-secondary" : "bg-primary text-white"}`}>
              {locked ? <><LockOpen size={13} /> แก้ผลอีกครั้ง</> : <><CheckCircle2 size={13} /> ยืนยันผล Calibration</>}
            </button>
          </form>
        )}
      </div>

      <CalibrationTable cycleId={cycleId} rows={rows} canEdit={canEdit} />
    </>,
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-text-secondary">{label}</p>
      <p className="mt-1 text-lg font-bold tabular-nums">{value}</p>
    </div>
  );
}
