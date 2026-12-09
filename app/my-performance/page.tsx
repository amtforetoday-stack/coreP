import Link from "next/link";
import { redirect } from "next/navigation";
import { Award, Users, CalendarCheck, ArrowRight } from "lucide-react";
import { getViewer } from "@/lib/demo";
import { getSql } from "@/lib/pg";
import { getMyPerformance, QUARTER_SUM_TEAMS } from "@/lib/performance";
import { buildCoach } from "@/lib/coach";
import { bangkokToday } from "@/lib/attendance-score";
import { CoachPanel } from "@/components/coach-panel";
import { DemoNotice } from "@/components/perf-ui";
import { PageHeader, Notice, YearPicker, ScoreRing, Bar, scoreColor, scoreLabel, parseYear } from "@/components/perf-ui";

export const dynamic = "force-dynamic";

function Pillar({
  href,
  icon: Icon,
  step,
  title,
  weight,
  score,
  detail,
}: {
  href: string;
  icon: React.ElementType;
  step: number;
  title: string;
  weight: number;
  score: number | null;
  detail: string;
}) {
  return (
    <Link href={href} className="ft-card ft-card-interactive group flex flex-col gap-3 p-5">
      <div className="flex items-start justify-between">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: "rgba(255,88,45,.1)" }}>
          <Icon className="h-5 w-5 text-[#ff582d]" />
        </div>
        <span className="rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: "rgba(255,88,45,.1)", color: "#d93f17" }}>
          {Math.round(weight * 100)}%
        </span>
      </div>
      <div>
        <p className="text-[11px] uppercase tracking-wider text-muted">ขั้นที่ {step}</p>
        <p className="font-medium">{title}</p>
        <p className="mt-0.5 text-xs text-muted">{detail}</p>
      </div>
      <div className="mt-auto flex items-end justify-between">
        <span className="text-3xl font-bold" style={{ color: score !== null ? scoreColor(score) : "#cbd5e1" }}>
          {score !== null ? Math.round(score) : "—"}
        </span>
        <span className="inline-flex items-center gap-1 text-xs text-muted group-hover:text-[#d93f17]">
          ดูรายละเอียด <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </div>
      <Bar pct={score !== null ? score / 100 : null} />
    </Link>
  );
}

export default async function MyPerformancePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getViewer();
  if (!session) redirect("/login");
  const year = parseYear((await searchParams).year);

  // C-Level: their performance is the C-Level page (own card only) — owner 2026-12-09
  if (session.employeeId) {
    const [me] = await getSql()<{ c: boolean }[]>`SELECT COALESCE(is_c_level, false) AS c FROM employees WHERE id = ${session.employeeId}`;
    if (me?.c) redirect(`/clevel-performance?year=${year}`);
  }
  const p = await getMyPerformance(session.email, session.employeeId, year);
  const att = p.attendance?.result ?? null;
  const [emp] = session.employeeId ? await getSql()<{ team_id: string | null }[]>`SELECT team_id FROM employees WHERE id = ${session.employeeId}` : [];
  const coach = p.core && p.core.rows.length && year === Number(bangkokToday().slice(0, 4))
    ? buildCoach(p.core, bangkokToday(), QUARTER_SUM_TEAMS.has(emp?.team_id ?? ""))
    : null;

  const W = p.weights;
  const cl = p.clevel;
  const pillars = [
    cl
      ? {
          href: `/clevel-performance?year=${year}`,
          icon: Award,
          title: "Core Performance",
          weight: W.core,
          score: cl.teamScore,
          detail: "Core ของทีมที่ดูแล (C-Level)",
        }
      : {
          href: `/core-performance?year=${year}`,
          icon: Award,
          title: "Core Performance",
          weight: W.core,
          score: p.core?.score ?? null,
          detail: p.core?.rows.length ? `${p.core.rows.length} หัวข้อ KPI รายบุคคล` : "ยังไม่มี KPI รายบุคคล",
        },
    ...(cl ? [] : [{
      href: "/performance-360",
      icon: Users,
      title: "Performance 360",
      weight: W.review,
      score: p.reviewScore,
      detail: p.review ? `รอบ ${p.review.cycle_name} · ${p.review.overall_score?.toFixed(2)} / 5` : "ยังไม่มีผลประเมิน",
    }]),
    ...(cl ? [] : [{
      href: `/team-attendance?year=${year}`,
      icon: CalendarCheck,
      title: "Team Attendance",
      weight: W.attendance,
      score: p.attendanceScore,
      detail: att?.total != null ? `${att.total} / 10 คะแนน${att.cameraPending ? " · ไม่มีข้อมูลกล้อง" : ""}` : "ยังไม่มีข้อมูล",
    },]),
  ];

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <DemoNotice demoOf={session.demoOf} email={session.email} />
      <PageHeader
        eyebrow="My Performance"
        title={p.hr?.full_name || session.name}
        subtitle={[p.hr?.department, p.hr?.job_title, `ปี ${year}`].filter(Boolean).join(" · ")}
        right={<YearPicker year={year} basePath="/my-performance" />}
      />

      {p.hrError && <Notice tone="warn">{p.hrError} — Performance 360 และ Team Attendance จะยังไม่มีคะแนน</Notice>}

      <div className="ft-hero relative mb-6 flex flex-col items-center gap-8 overflow-hidden rounded-2xl p-8 md:flex-row">
        <ScoreRing score={p.total} size={160} />
        <div className="flex-1 text-center md:text-left">
          <p className="mb-1 text-sm font-medium text-[#c85200]">คะแนนรวม</p>
          <p className="mb-2 text-5xl font-bold" style={{ color: p.total !== null ? scoreColor(p.total) : "#94a3b8", letterSpacing: "-0.03em" }}>
            {p.total !== null ? Math.round(p.total) : "—"}
            {p.total !== null && <span className="text-2xl font-normal text-slate-400">/100</span>}
          </p>
          {p.total !== null && (
            <span className="inline-flex rounded-full px-3 py-1 text-sm font-semibold" style={{ background: `color-mix(in srgb, ${scoreColor(p.total)} 14%, white)`, color: scoreColor(p.total) }}>
              {scoreLabel(p.total)}
            </span>
          )}
          <p className="mt-3 text-xs text-muted">
            {cl
              ? <>C-Level: คะแนน = Core ของทีมที่ดูแล 100% · ไม่นับ Performance 360 และ Team Attendance</>
              : <>Core Performance {Math.round(W.core * 100)}% + Performance 360 {Math.round(W.review * 100)}% + Team Attendance {Math.round(W.attendance * 100)}% · ส่วนที่ยังไม่มีข้อมูลนับเป็น 0</>}
          </p>
        </div>
        <div className="min-w-[220px] shrink-0 space-y-3 rounded-xl bg-white/80 p-4 shadow-sm ring-1 ring-[#ffd9c7]">
          {pillars.map((x) => (
            <div key={x.title}>
              <div className="mb-1 flex justify-between gap-3 text-xs">
                <span className="text-muted">{x.title}</span>
                <span className="font-semibold text-[#0f172a]">{x.score !== null ? Math.round(x.score) : "—"}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full" style={{ background: "#ffe8dc" }}>
                <div className="h-full rounded-full" style={{ width: `${x.score ?? 0}%`, background: "linear-gradient(90deg,#ff582d,#fe6d00,#ffab24)" }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className={`grid grid-cols-1 gap-4 ${cl ? "md:grid-cols-1 max-w-md" : "md:grid-cols-3"}`}>
        {pillars.map((x, i) => <Pillar key={x.title} step={i + 1} {...x} />)}
      </div>

      {coach && <CoachPanel coach={coach} compact />}
    </div>
  );
}
