import { redirect } from "next/navigation";
import Link from "next/link";
import { ExternalLink, Paperclip, Target } from "lucide-react";
import { getViewer } from "@/lib/demo";
import { getCorePerformance } from "@/lib/performance";
import { formatValue } from "@/lib/kpi";
import { DemoNotice } from "@/components/perf-ui";
import { PageHeader, Notice, YearPicker, ScoreRing, Bar, parseYear, scoreColor } from "@/components/perf-ui";

export const dynamic = "force-dynamic";

const SHEET_URL =
  "https://docs.google.com/spreadsheets/d/1z6DgPJaVuqU6Q6rQKCO7378KsFD6ENVPVo3-BNSz2TQ/edit";

const QUARTERS = [1, 2, 3, 4] as const;
const QUARTER_MONTHS = ["ม.ค.–มี.ค.", "เม.ย.–มิ.ย.", "ก.ค.–ก.ย.", "ต.ค.–ธ.ค."];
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
        subtitle="KPI รายบุคคล เทียบเป้าหมาย · สรุปรายไตรมาส"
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
        <b>วิธีคิดคะแนน</b> · ทุกหัวข้อแสดงเป็นรายไตรมาส ·
        หัวข้อรายเดือน: % ของแต่ละเดือน = ยอดจริง ÷ เป้า (ยิ่งต่ำยิ่งดี: เป้า ÷ ยอดจริง) <b>ไม่เกิน 100%</b> แล้วเฉลี่ย 3 เดือนเป็น % ของไตรมาส ·
        หัวข้อรายไตรมาส: รวม/เฉลี่ยทั้งไตรมาสแล้วเทียบเป้าไตรมาส ·
        หัวข้อแบบเป็นขั้น (เช่น ค่าเบี้ยปรับ): ยอดทั้งไตรมาสเทียบขั้น ระหว่างขั้นคิดตามสัดส่วน ·
        คะแนนไตรมาส = เฉลี่ย % ทุก KPI · คะแนนปี = เฉลี่ยไตรมาสที่ปิดแล้ว (ปิดอัตโนมัติวันที่ 10 ของเดือนถัดจากไตรมาส ตัวเลขแช่แข็ง) ·
        เดือนที่ยังไม่ได้ตั้งเป้าใช้เป้าล่าสุดก่อนหน้า (มี *) ·
        <b>เดือนที่ควรมีตัวเลขแต่ว่าง นับเป็น 0</b> (ตั้งแต่เดือนถัดจากเดือนเริ่มงาน ถึงเดือนล่าสุดที่ปิดยอด · ปิดยอดวันที่ 10 ของเดือนถัดไป)
      </Notice>

      {!core || core.rows.length === 0 ? (
        <Notice tone="warn">ยังไม่มี KPI รายบุคคลของคุณในปี {year}</Notice>
      ) : (
        <>
          <div className="ft-card mb-6 flex flex-wrap items-center gap-6 p-6">
            <ScoreRing score={core.score} size={120} />
            <div>
              <p className="text-sm text-muted">คะแนน Core Performance ทั้งปี</p>
              <p className="text-xs text-muted mt-1">คะแนนปี = เฉลี่ยคะแนนไตรมาสที่ปิดแล้ว · คะแนนไตรมาส = เฉลี่ย % ของทุก KPI ในไตรมาสนั้น · ไม่เกิน 100</p>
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
                        <div className="text-[11px] text-muted">
                          {row.topic.direction === "down_good" ? "ยิ่งต่ำยิ่งดี" : "ยิ่งสูงยิ่งดี"} · {row.rule.agg === "last" ? "วัดรายไตรมาส · ใช้เดือนล่าสุดที่ปิดยอด" : row.rule.period === "quarter" ? "วัดรายไตรมาส" : "วัดรายเดือน → เฉลี่ยไตรมาส"}
                        </div>
                        <div className="mt-1 text-[11px] leading-snug text-muted">สูตร: {row.rule.formula}</div>
                        <div className="mt-1">
                          <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] ${row.rule.auto ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                            {row.rule.source}
                          </span>
                        </div>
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
                            <div className="mt-1 text-[10px] leading-snug text-muted" title="ยอดรายเดือน (% ของเดือน)">
                              {c.months.map((m) => (
                                <div key={m.month} className={m.missing ? "text-red-500" : undefined}>
                                  {`${MONTHS[Number(m.month.slice(5)) - 1]} ${m.missing ? "0 (ว่าง)" : formatValue(m.actual, row.topic.kind)}${m.pct !== null && row.rule.period === "month" ? ` (${Math.round(m.pct * 100)}%)` : ""}`}
                                </div>
                              ))}
                            </div>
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
                    <td className="px-5 py-3 font-medium">คะแนนไตรมาส <span className="text-[11px] font-normal text-muted">· เฉลี่ย % ทุก KPI</span></td>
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
        </>
      )}
    </div>
  );
}
