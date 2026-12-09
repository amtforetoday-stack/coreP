import { notFound } from "next/navigation";
import { DemoNotice, Notice } from "@/components/perf-ui";
import { ReviewShell } from "@/components/reviews/shell";
import { SummaryCard } from "@/components/reviews/summary-card";
import { RadarReport } from "@/components/reviews/radar-report";
import { subjectResult } from "@/lib/review-results";
import { getScheduleCycle, thaiDate } from "@/lib/review-steps";
import { peopleByIds, requireViewer, roleLine } from "@/lib/review-360";

export const metadata = { title: "ผลประเมินของฉัน · Performance 360" };
export const dynamic = "force-dynamic";

/** My own result — opens on the release date HR set (after calibration). */
export default async function MyResultPage(props: { params: Promise<{ cycleId: string }> }) {
  const { cycleId } = await props.params;
  const viewer = await requireViewer();
  const cycle = await getScheduleCycle(cycleId);
  if (!cycle || cycle.is_test) notFound();
  const shell = (children: React.ReactNode) => (
    <ReviewShell title={`ผลประเมินของฉัน · ${cycle.name}`} subtitle="ผ่านการ Calibration โดย HR และผู้บริหารแล้ว" back={{ href: "/performance-360/history", label: "รอบที่ผ่านมา" }}>
      <DemoNotice demoOf={viewer.demoOf} email={viewer.email} />
      {children}
    </ReviewShell>
  );
  if (!cycle.results_released_at)
    return shell(<Notice tone="warn">ผลรอบนี้ยังไม่ประกาศ — HR จะประกาศผลวันที่ {thaiDate(cycle.result_on)} และส่งอีเมลแจ้งพร้อมลิงก์ 🙏</Notice>);
  const me = viewer.employeeId;
  const [r, people] = await Promise.all([subjectResult(cycleId, me), peopleByIds([me])]);
  if (!r) return shell(<Notice tone="warn">รอบนี้ไม่มีผลประเมินของคุณ — อาจเพราะยังไม่เข้าเกณฑ์ หรือไม่มีใครส่งแบบประเมินให้</Notice>);
  const p = people.get(me);
  return shell(
    <>
      <SummaryCard
        subjectName={p?.name ?? viewer.name ?? ""}
        subjectRole={roleLine(p)}
        overallScore={r.score.final}
        perCompetency={[]}
        perReviewType={r.score.per_review_type}
        submittedByType={r.submittedByType}
      />
      <RadarReport report={r.report} levelNote={r.levelNote} />
      <Notice>ผลนี้บันทึกใน HR.foretoday.asia แล้ว · ใช้คุยกับหัวหน้าใน 1on1 ร่วมกับ Core Performance</Notice>
    </>,
  );
}
