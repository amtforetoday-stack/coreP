import { redirect } from "next/navigation";
import Link from "next/link";
import { Paperclip, Target } from "lucide-react";
import { getViewer } from "@/lib/demo";
import { getCorePerformance, QUARTER_SUM_TEAMS } from "@/lib/performance";
import { buildCoach, buildClevelCoach } from "@/lib/coach";
import { bangkokToday } from "@/lib/attendance-score";
import { CoachPanel, PlanColumns } from "@/components/coach-panel";
import { getSql } from "@/lib/pg";
import { getClevelPerformance } from "@/lib/clevel";
import { mName, teamName } from "@/lib/clevel-labels";
import { formatValue } from "@/lib/kpi";
import { DemoNotice } from "@/components/perf-ui";
import { PageHeader, Notice, ScoreRing, Bar, parseYear, scoreColor } from "@/components/perf-ui";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const QUARTERS = [1, 2, 3, 4] as const;
const QUARTER_MONTHS = ["ม.ค.–มี.ค.", "เม.ย.–มิ.ย.", "ก.ค.–ก.ย.", "ต.ค.–ธ.ค."];

export default async function CorePerformancePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getViewer();
  if (!session) redirect("/login");
  const year = parseYear((await searchParams).year);

  // C-Level (owner 2026-12-09): Core Performance = the teams they own, not personal KPIs
  const [me] = session.employeeId ? await getSql()<{ c: boolean; team_id: string | null }[]>`SELECT COALESCE(is_c_level, false) AS c, team_id FROM employees WHERE id = ${session.employeeId}` : [];
  if (me?.c) {
    const cr = await getClevelPerformance(year);
    const row = cr.rows.find((r) => r.id === session.employeeId) ?? null;
    const teamMin = cr.settings?.teamMin ?? 60;
    const cc = row ? buildClevelCoach(row.teams.map((t) => ({ name: `${teamName(t.teamId)}${t.scope ? ` ${t.scope}` : ""}`, score: t.score, months: t.months.length })), row.teamScore, teamMin) : null;
    return (
      <div className="mx-auto max-w-7xl px-6 py-8">
        <DemoNotice demoOf={session.demoOf} email={session.email} />
        <PageHeader eyebrow="Core Performance · C-Level" title="Core Performance" subtitle="Core ของทีมที่ดูแล · เฉลี่ยตามจำนวนเดือนที่ดูแลจริง" />
        {!row || row.teams.length === 0 ? (
          <Notice tone="warn">ยังไม่มีทีมที่ดูแลในปี {year}</Notice>
        ) : (
          <>
            <div className="ft-card mb-6 flex flex-wrap items-center gap-6 p-6">
              <ScoreRing score={row.teamScore === null ? null : Math.round(row.teamScore * 10) / 10} size={120} decimals={1} />
              <div>
                <p className="text-sm text-muted">คะแนน Core ของทีมที่ดูแล ทั้งปี</p>
                {row.fails.length > 0 && <p className="mt-1 text-xs text-muted">{row.fails.join(" · ")}</p>}
              </div>
              <Link href={`/clevel-performance?year=${year}`} className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2 text-sm hover:border-border-strong">
                ดู Overall C-Level
              </Link>
            </div>
            <div className="ft-card overflow-hidden">
              <div className="flex items-center gap-2 border-b border-border px-5 py-4">
                <Target className="h-4 w-4 text-[#ff582d]" />
                <h2 className="font-medium">ทีมที่ดูแล รายไตรมาส · {year}</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted">
                      <th className="px-5 py-3 font-normal">ทีม · ช่วงที่ดูแล</th>
                      {QUARTERS.map((q) => (
                        <th key={q} className="px-3 py-3 text-right font-normal">Q{q} <span className="text-[10px]">({QUARTER_MONTHS[q - 1]})</span></th>
                      ))}
                      <th className="px-5 py-3 text-right font-normal min-w-[120px]">เฉลี่ย</th>
                    </tr>
                  </thead>
                  <tbody>
                    {row.teams.map((t) => (
                      <tr key={`${t.teamId}|${t.scope ?? ""}`} className="border-t border-border align-top">
                        <td className="px-5 py-3 min-w-[240px] max-w-[360px]">
                          <div className="font-medium">{teamName(t.teamId)}{t.scope ? ` ${t.scope}` : ""}</div>
                          <div className="mt-1 text-[11px] leading-snug text-muted">
                            {mName(t.months[0])}{t.months.length > 1 ? `–${mName(t.months[t.months.length - 1])}` : ""} ({t.months.length} เดือน){t.note ? ` · ${t.note}` : ""}
                          </div>
                        </td>
                        {QUARTERS.map((q) => {
                          const c = t.quarters.find((x) => x.q === q);
                          if (!c) return <td key={q} className="px-3 py-3 text-right text-muted">—</td>;
                          return (
                            <td key={q} className="px-3 py-3 text-right whitespace-nowrap">
                              <div className="font-semibold" style={{ color: c.score !== null ? scoreColor(c.score) : undefined }}>{c.score !== null ? `${c.score.toFixed(1)}%` : "—"}</div>
                              <div className="text-xs text-muted">× {c.months} เดือน</div>
                            </td>
                          );
                        })}
                        <td className="px-5 py-3 text-right">
                          <div className="font-semibold" style={{ color: t.score !== null ? scoreColor(t.score) : undefined }}>{t.score !== null ? `${t.score.toFixed(1)}%` : "—"}</div>
                          <Bar pct={t.score !== null ? t.score / 100 : null} />
                        </td>
                      </tr>
                    ))}
                    <tr className="border-t-2 border-border bg-slate-50 font-medium">
                      <td className="px-5 py-3">คะแนนรวม (ถ่วงตามเดือนที่ดูแล)</td>
                      <td colSpan={4} />
                      <td className="px-5 py-3 text-right" style={{ color: row.teamScore !== null ? scoreColor(row.teamScore) : undefined }}>{row.teamScore !== null ? row.teamScore.toFixed(1) : "—"}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
            {cc && (
              <div className="ft-card mt-6 p-5">
                <h2 className="font-medium">แนะนำการยกระดับคะแนนทีม</h2>
                <p className="mt-1 text-sm text-muted">
                  {cc.gap ? `ขาดอีก ${cc.gap.toFixed(1)} คะแนนถึงเกณฑ์ ${teamMin}%` : `ผ่านเกณฑ์ ${teamMin}% แล้ว รักษาไว้จนปิดปี`}
                  {cc.levers.length > 0 && " · ทีมที่ยกขึ้นแล้วได้คะแนนมากที่สุด (ถ่วงตามเดือนที่ดูแล):"}
                </p>
                {cc.levers.length > 0 && (
                  <ul className="mt-2 space-y-1 text-sm">
                    {cc.levers.map((l) => (
                      <li key={l.name}>• <b>{l.name}</b> ตอนนี้ {l.score!.toFixed(1)}% · น้ำหนัก {Math.round(l.weight * 100)}% ของคะแนน · ถ้ายกเป็น 70% ได้ +{l.gainIf70.toFixed(1)} คะแนน</li>
                    ))}
                  </ul>
                )}
                <div className="mt-4"><PlanColumns plan={{ now: cc.plays.filter((p) => p.when === "now"), month: cc.plays.filter((p) => p.when === "month"), ask: cc.plays.filter((p) => p.when === "ask") }} /></div>
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  const core = session.employeeId ? await getCorePerformance(session.employeeId, year) : null;
  const coach = core && core.rows.length && year === Number(bangkokToday().slice(0, 4))
    ? buildCoach(core, bangkokToday(), QUARTER_SUM_TEAMS.has(me?.team_id ?? ""))
    : null;

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      <DemoNotice demoOf={session.demoOf} email={session.email} />
      <PageHeader
        eyebrow="Core Performance · น้ำหนัก 60%"
        title="Core Performance"
        subtitle="KPI รายบุคคล เทียบเป้าหมาย · สรุปรายไตรมาส"
      />


      {!core || core.rows.length === 0 ? (
        <Notice tone="warn">ยังไม่มี KPI รายบุคคลของคุณในปี {year}</Notice>
      ) : (
        <>
          <div className="ft-card mb-6 flex flex-wrap items-center gap-6 p-6">
            <ScoreRing score={core.score} size={120} />
            <div>
              <p className="text-sm text-muted">คะแนน Core Performance ทั้งปี</p>
            </div>
            <Link href="/kpi-entry" className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2 text-sm hover:border-border-strong">
              <Paperclip className="h-3.5 w-3.5" /> บันทึกตัวเลข + หลักฐาน
            </Link>
          </div>

          <div className="ft-card overflow-hidden">
            <div className="flex items-center gap-2 border-b border-border px-5 py-4">
              <Target className="h-4 w-4 text-[#ff582d]" />
              <h2 className="font-medium">KPI รายไตรมาส · {year}</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="px-5 py-3 font-normal">หัวข้อ · สูตร · ที่มา</th>
                    {QUARTERS.map((q) => (
                      <th key={q} className="px-3 py-3 text-right font-normal">
                        Q{q} <span className="text-[10px]">({QUARTER_MONTHS[q - 1]})</span>
                        {core.quarters.find((x) => x.q === q)?.closed && <span className="ml-1 rounded bg-slate-100 px-1 text-[10px]">ปิดแล้ว</span>}
                      </th>
                    ))}
                    <th className="px-5 py-3 text-right font-normal min-w-[120px]">เฉลี่ย</th>
                  </tr>
                </thead>
                <tbody>
                  {core.rows.map((row) => (
                    <tr key={row.topic.id} className="border-t border-border align-top">
                      <td className="px-5 py-3 min-w-[240px] max-w-[320px]">
                        <div className="font-medium">{row.topic.shortLabel ?? row.topic.label}</div>
                        <div className="mt-1 text-[11px] leading-snug text-muted">สูตร: {row.rule.formula}</div>
                      </td>
                      {QUARTERS.map((q) => {
                        const c = row.quarters.find((x) => x.q === q);
                        if (!c) return <td key={q} className="px-3 py-3 text-right text-muted">—</td>;
                        return (
                          <td key={q} className="px-3 py-3 text-right whitespace-nowrap">
                            <div className="font-semibold" style={{ color: c.pct !== null ? scoreColor(c.pct * 100) : undefined }}>
                              {c.pct !== null ? `${Math.round(c.pct * 100)}%` : "—"}
                            </div>
                            <div className="text-xs">{formatValue(c.actual, row.topic.kind)}</div>
                            {c.target !== null && (
                              <div className="text-[10px] text-muted">เป้า {formatValue(c.target, row.topic.kind)}{c.targetCarried ? "*" : ""}</div>
                            )}
                            {c.steps && (
                              <div className="text-[10px] text-muted">ขั้น: {c.steps.map((x) => `${formatValue(x.at, row.topic.kind)}→${x.pct}%`).join(" · ")}</div>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-5 py-3 text-right">
                        <div className="font-semibold">{row.avgPct !== null ? `${Math.round(row.avgPct * 100)}%` : "—"}</div>
                        <div className="mt-1"><Bar pct={row.avgPct} /></div>
                      </td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-border-strong bg-surface-muted/40">
                    <td className="px-5 py-3 font-medium">คะแนนไตรมาส</td>
                    {QUARTERS.map((q) => {
                      const x = core.quarters.find((y) => y.q === q);
                      return (
                        <td key={q} className="px-3 py-3 text-right font-semibold" style={{ color: x?.score != null ? scoreColor(x.score) : undefined }}>
                          {x?.score != null ? Math.round(x.score) : "—"}
                        </td>
                      );
                    })}
                    <td className="px-5 py-3 text-right font-semibold">{core.score !== null ? Math.round(core.score) : "—"}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          {coach && <CoachPanel coach={coach} />}
        </>
      )}
    </div>
  );
}
