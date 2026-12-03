import { redirect } from "next/navigation";
import { ExternalLink, Target } from "lucide-react";
import { getViewer } from "@/lib/demo";
import { getCorePerformance } from "@/lib/performance";
import { formatValue } from "@/lib/kpi";
import { DemoNotice } from "@/components/perf-ui";
import { PageHeader, Notice, YearPicker, ScoreRing, Bar, parseYear } from "@/components/perf-ui";

export const dynamic = "force-dynamic";

const SHEET_URL =
  "https://docs.google.com/spreadsheets/d/1z6DgPJaVuqU6Q6rQKCO7378KsFD6ENVPVo3-BNSz2TQ/edit";

const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

export default async function CorePerformancePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getViewer();
  if (!session) redirect("/login");
  const year = parseYear((await searchParams).year);

  const core = session.employeeId ? await getCorePerformance(session.employeeId, year) : null;

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      <DemoNotice demoOf={session.demoOf} email={session.email} />
      <PageHeader
        eyebrow="Core Performance · น้ำหนัก 60%"
        title="Core Performance"
        subtitle="KPI รายบุคคล เทียบเป้าหมายรายเดือน"
        right={
          <div className="flex items-center gap-2">
            <YearPicker year={year} basePath="/core-performance" />
            <a href={SHEET_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2 text-sm hover:border-border-strong">
              Google Sheet <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        }
      />

      <Notice>
        ตัวเลขชุดนี้มาจากข้อมูล KPI ในระบบ Core Performance · การดึงคะแนนจาก Google Sheet &quot;Core Performance 2026&quot; อัตโนมัติจะทำในขั้นถัดไป
      </Notice>

      {!core || core.rows.length === 0 ? (
        <Notice tone="warn">ยังไม่มี KPI รายบุคคลของคุณในปี {year}</Notice>
      ) : (
        <>
          <div className="ft-card mb-6 flex flex-wrap items-center gap-6 p-6">
            <ScoreRing score={core.score} size={120} />
            <div>
              <p className="text-sm text-muted">คะแนน Core Performance เฉลี่ยทั้งปี</p>
              <p className="text-xs text-muted mt-1">เฉลี่ย % ที่ทำได้เทียบเป้าของทุกหัวข้อ (ทำเกินเป้าได้สูงสุด 120% ต่อเดือน, คะแนนรวมไม่เกิน 100)</p>
            </div>
          </div>

          <div className="ft-card overflow-hidden">
            <div className="flex items-center gap-2 border-b border-border px-5 py-4">
              <Target className="h-4 w-4 text-[#ff582d]" />
              <h2 className="font-medium">KPI รายเดือน · {year}</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="px-5 py-3 font-normal">หัวข้อ</th>
                    {MONTHS.map((m) => <th key={m} className="px-2 py-3 text-right font-normal">{m}</th>)}
                    <th className="px-5 py-3 text-right font-normal min-w-[120px]">เฉลี่ย</th>
                  </tr>
                </thead>
                <tbody>
                  {core.rows.map((row) => (
                    <tr key={row.topic.id} className="border-t border-border align-top">
                      <td className="px-5 py-3">
                        <div className="font-medium">{row.topic.shortLabel ?? row.topic.label}</div>
                        <div className="text-[11px] text-muted">{row.topic.direction === "down_good" ? "ยิ่งต่ำยิ่งดี" : "ยิ่งสูงยิ่งดี"}</div>
                      </td>
                      {MONTHS.map((_, i) => {
                        const key = `${year}-${String(i + 1).padStart(2, "0")}`;
                        const m = row.months.find((x) => x.month === key);
                        return (
                          <td key={key} className="px-2 py-3 text-right whitespace-nowrap">
                            {m?.actual !== null && m?.actual !== undefined ? formatValue(m.actual, row.topic.kind) : <span className="text-muted">—</span>}
                            {m?.target ? <div className="text-[10px] text-muted">เป้า {formatValue(m.target, row.topic.kind)}</div> : null}
                          </td>
                        );
                      })}
                      <td className="px-5 py-3 text-right">
                        <div className="font-semibold">{row.avgPct !== null ? `${Math.round(row.avgPct * 100)}%` : "—"}</div>
                        <div className="mt-1"><Bar pct={row.avgPct} /></div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
