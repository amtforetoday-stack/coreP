import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Building2, Layers, Radar as RadarIcon, Scale, Users } from "lucide-react";
import { getSql } from "@/lib/pg";
import { DemoNotice, Notice } from "@/components/perf-ui";
import { ReviewShell } from "@/components/reviews/shell";
import { CyclePicker, TierBars } from "@/components/reviews/cycle-picker";
import { ScoreRadar } from "@/components/charts";
import { closedCycles, finalScores, tierOf, TIERS } from "@/lib/review-results";
import { getScheduleCycle } from "@/lib/review-steps";
import { peopleByIds, realAccess, requireViewer } from "@/lib/review-360";
import { AXIS_LABEL, type QAxis } from "@/lib/review-question-bank";
import { JOB_LEVELS } from "@/lib/job-profile";
import { SCORE_SOURCE_TH, type ReviewType } from "@/lib/review-constants";

export const metadata = { title: "ภาพรวมทั้งบริษัท · Performance 360" };
export const dynamic = "force-dynamic";

const RADAR_AXES: QAxis[] = ["integrity", "communication", "accountability", "role", "leadership"];
const avg = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
const f2 = (x: number | null) => (x == null ? "—" : x.toFixed(2));

/** Leadership: the whole company's result for one closed round (final scores = after calibration). */
export default async function OverviewPage(props: { params: Promise<{ cycleId: string }> }) {
  const { cycleId } = await props.params;
  const viewer = await requireViewer();
  if (!(await realAccess()).calibrator) redirect("/performance-360");
  const cycle = await getScheduleCycle(cycleId);
  if (!cycle) notFound();
  const sql = getSql();
  const [cycles, scores] = await Promise.all([closedCycles(), finalScores(cycleId)]);
  const shell = (children: React.ReactNode) => (
    <ReviewShell title={`ภาพรวมทั้งบริษัท · ${cycle.name}`} subtitle={cycle.calibrated_at ? "คะแนนหลัง Calibration" : "คะแนนที่คำนวณได้ — ยังไม่ยืนยัน Calibration"} wide>
      <DemoNotice demoOf={viewer.demoOf} email={viewer.email} />
      <CyclePicker base="/performance-360/overview" current={cycleId} cycles={cycles} />
      {children}
    </ReviewShell>
  );
  if (cycle.status !== "closed") return shell(<Notice tone="warn">ภาพรวมจะพร้อมหลังปิดรับแบบประเมิน</Notice>);
  if (!scores.length) return shell(<Notice tone="warn">รอบนี้ยังไม่มีผลสรุป — ไม่มีใครส่งแบบประเมิน หรือยังไม่ได้คำนวณคะแนน</Notice>);

  const ids = scores.map((s) => s.subject_id);
  const [people, levels, [forms], axisRows, typeRows] = await Promise.all([
    peopleByIds(ids),
    sql<{ id: number; job_level: string | null }[]>`SELECT id::int, job_level FROM employees WHERE id = ANY(${ids}::bigint[])`,
    sql<{ done: number; total: number }[]>`
      SELECT count(*) FILTER (WHERE submitted_at IS NOT NULL)::int AS done, count(*)::int AS total FROM review_assignments WHERE cycle_id = ${cycleId}`,
    sql<{ axis: QAxis; self: boolean; v: number }[]>`
      SELECT q.axis, (ra.review_type = 'self') AS self, avg(coalesce(a.override_rating, a.effective_rating))::float8 AS v
      FROM review_answers a JOIN review_assignments ra ON ra.id = a.assignment_id JOIN review_questions q ON q.id = a.question_id
      WHERE ra.cycle_id = ${cycleId} AND ra.submitted_at IS NOT NULL AND q.counts_in_score AND q.axis IS NOT NULL
        AND coalesce(a.override_rating, a.effective_rating) IS NOT NULL
      GROUP BY 1, 2`,
    sql<{ review_type: ReviewType; v: number; n: number }[]>`
      SELECT ra.review_type::text, avg(coalesce(a.override_rating, a.effective_rating))::float8 AS v, count(DISTINCT ra.id)::int AS n
      FROM review_answers a JOIN review_assignments ra ON ra.id = a.assignment_id JOIN review_questions q ON q.id = a.question_id
      WHERE ra.cycle_id = ${cycleId} AND ra.submitted_at IS NOT NULL AND q.counts_in_score AND coalesce(a.override_rating, a.effective_rating) IS NOT NULL
      GROUP BY 1`,
  ]);
  const levelBy = new Map(levels.map((l) => [l.id, l.job_level]));
  const rows = scores.map((s) => ({ ...s, p: people.get(s.subject_id), level: levelBy.get(s.subject_id) ?? null }));

  const dist = TIERS.map((t) => ({ label: t.label, color: t.color, n: rows.filter((r) => r.final != null && tierOf(r.final).key === t.key).length }));
  const group = <K extends string>(keyOf: (r: (typeof rows)[number]) => K) => {
    const m = new Map<K, typeof rows>();
    for (const r of rows) m.set(keyOf(r), [...(m.get(keyOf(r)) ?? []), r]);
    return [...m.entries()].map(([k, rs]) => ({ key: k, n: rs.length, avg: avg(rs.map((r) => r.final)), tiers: TIERS.map((t) => rs.filter((r) => r.final != null && tierOf(r.final).key === t.key).length) }));
  };
  const teams = group((r) => r.p?.team_name ?? "ไม่ระบุทีม").sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0));
  const byLevel = group((r) => r.level ?? "—");
  const levelRows = [...JOB_LEVELS.map((l) => ({ label: l.label, g: byLevel.find((x) => x.key === l.key) })), { label: "ยังไม่ระบุระดับ", g: byLevel.find((x) => x.key === "—") }].filter((x) => x.g);

  const axisVal = (axis: QAxis, self: boolean) => axisRows.find((r) => r.axis === axis && r.self === self)?.v ?? null;
  const radar = RADAR_AXES.map((a) => ({ label: AXIS_LABEL[a], others: axisVal(a, false), self: axisVal(a, true), bar: 3 }));
  const sorted = [...rows].filter((r) => r.final != null).sort((a, b) => b.final! - a.final!);
  const watch = sorted.filter((r) => r.final! < 2.5);
  const pct = forms?.total ? Math.round((forms.done / forms.total) * 100) : 0;

  const card = "rounded-2xl border border-border bg-surface p-5";
  const h2 = "mb-3 inline-flex items-center gap-2 text-sm font-bold";
  return shell(
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="คนที่ได้รับการประเมิน" value={`${rows.length} คน`} />
        <Stat label="แบบประเมินที่ส่ง" value={`${forms?.done ?? 0}/${forms?.total ?? 0} · ${pct}%`} />
        <Stat label="คะแนนเฉลี่ยทั้งบริษัท" value={f2(avg(rows.map((r) => r.final)))} />
        <Stat label="ปรับใน Calibration" value={`${rows.filter((r) => r.calibrated).length} คน`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className={card}>
          <h2 className={h2}><Scale size={16} className="text-primary" /> การกระจายคะแนน</h2>
          <TierBars rows={dist} />
          <p className="mt-2 text-[11px] text-text-secondary">3 = ทำได้ตามมาตรฐานของระดับตำแหน่ง (ดี) · ถ้าเกินครึ่งอยู่ 4–5 ควรเช็คความเข้มของการให้คะแนนใน Calibration</p>
        </div>
        <div className={card}>
          <h2 className={h2}><RadarIcon size={16} className="text-primary" /> 5 ด้านของทั้งบริษัท</h2>
          <ScoreRadar data={radar} height={260} />
          <p className="text-[11px] text-text-secondary">น้ำเงิน = คนอื่นประเมิน · ส้มเส้นประ = ประเมินตัวเอง · เทา = มาตรฐาน (3)</p>
        </div>
      </div>

      <div className={card}>
        <h2 className={h2}><Building2 size={16} className="text-primary" /> แยกตามทีม</h2>
        <GroupTable rows={teams.map((t) => ({ label: t.key, ...t }))} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className={card}>
          <h2 className={h2}><Layers size={16} className="text-primary" /> แยกตามระดับตำแหน่ง</h2>
          <GroupTable rows={levelRows.map((l) => ({ label: l.label, ...l.g! }))} />
        </div>
        <div className={card}>
          <h2 className={h2}><Users size={16} className="text-primary" /> คะแนนเฉลี่ยตามผู้ประเมิน</h2>
          <ul className="space-y-1.5 text-xs">
            {(["downward", "peer", "upward", "self"] as ReviewType[]).map((t) => {
              const r = typeRows.find((x) => x.review_type === t);
              return (
                <li key={t} className="flex items-center justify-between">
                  <span>{SCORE_SOURCE_TH[t]} <span className="text-text-secondary">({r?.n ?? 0} ฉบับ)</span></span>
                  <strong className="tabular-nums">{f2(r?.v ?? null)}</strong>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-[11px] text-text-secondary">ถ้าประเมินตัวเองสูงกว่าคนอื่นมาก = คนส่วนใหญ่ยังมองตัวเองสูงกว่าที่คนรอบตัวเห็น</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <PeopleList title="คะแนนสูงสุด 5 คน" rows={sorted.slice(0, 5)} cycleId={cycleId} />
        <PeopleList title={`ต่ำกว่า 2.50 — ควรมีแผนพัฒนา (${watch.length})`} rows={watch} cycleId={cycleId} empty="ไม่มีใครต่ำกว่า 2.50" />
      </div>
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

function GroupTable({ rows }: { rows: { label: string; n: number; avg: number | null; tiers: number[] }[] }) {
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,10rem)_3rem_1fr] items-center gap-3 text-xs">
          <span className="truncate font-medium">
            {r.label} <span className="text-text-secondary">· {r.n}</span>
          </span>
          <strong className="text-right tabular-nums">{r.avg == null ? "—" : r.avg.toFixed(2)}</strong>
          <span className="flex h-3 overflow-hidden rounded bg-surface-muted" title={TIERS.map((t, i) => `${t.label} ${r.tiers[i]}`).join(" · ")}>
            {[...TIERS].reverse().map((t) => {
              const i = TIERS.indexOf(t);
              return r.tiers[i] ? <span key={t.key} style={{ width: `${(r.tiers[i] / r.n) * 100}%`, background: t.color }} /> : null;
            })}
          </span>
        </li>
      ))}
    </ul>
  );
}

function PeopleList({ title, rows, cycleId, empty }: { title: string; rows: { subject_id: number; final: number | null; p?: { name: string; team_name: string | null } }[]; cycleId: string; empty?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-5">
      <h2 className="mb-2 text-sm font-bold">{title}</h2>
      {rows.length ? (
        <ul className="divide-y divide-border text-xs">
          {rows.map((r) => (
            <li key={r.subject_id}>
              <Link href={`/performance-360/summary/${cycleId}?subject=${r.subject_id}`} className="flex items-center justify-between py-1.5 hover:text-primary">
                <span>{r.p?.name ?? "Unknown"} <span className="text-text-secondary">· {r.p?.team_name ?? "—"}</span></span>
                <strong className="tabular-nums">{r.final?.toFixed(2)}</strong>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-text-secondary">{empty}</p>
      )}
    </div>
  );
}
