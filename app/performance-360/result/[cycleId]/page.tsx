import { notFound } from "next/navigation";
import { DemoNotice, Notice } from "@/components/perf-ui";
import { ReviewShell } from "@/components/reviews/shell";
import { SummaryCard } from "@/components/reviews/summary-card";
import { RadarReport } from "@/components/reviews/radar-report";
import { subjectResult } from "@/lib/review-results";
import { getScheduleCycle, thaiDate } from "@/lib/review-steps";
import { peopleByIds, realAccess, reportTree, requireViewer, roleLine } from "@/lib/review-360";

export const metadata = { title: "ผลประเมินของฉัน · Performance 360" };
export const dynamic = "force-dynamic";

/**
 * A result — my own, or (with ?subject) one of my reports' in the HR line. Opens on the release date.
 * Access follows the real login; HR / C-Level may open anyone's (also before release, also via "view as").
 */
export default async function MyResultPage(props: { params: Promise<{ cycleId: string }>; searchParams: Promise<{ subject?: string }> }) {
  const { cycleId } = await props.params;
  const { subject } = await props.searchParams;
  const viewer = await requireViewer();
  const cycle = await getScheduleCycle(cycleId);
  if (!cycle || cycle.is_test) notFound();
  const shell = (children: React.ReactNode) => (
    <ReviewShell title={`ผลประเมิน · ${cycle.name}`} subtitle="ผ่านการ Calibration โดย HR และผู้บริหารแล้ว" back={{ href: "/performance-360/history", label: "รอบที่ผ่านมา" }}>
      <DemoNotice demoOf={viewer.demoOf} email={viewer.email} />
      {children}
    </ReviewShell>
  );
  const access = await realAccess();
  const realMe = access.calibrator && viewer.demoOf ? viewer.employeeId : (access.employeeId ?? viewer.employeeId);
  if (viewer.demoOf && !access.calibrator) return shell(<Notice tone="warn">โหมดดูแทนเปิดดูผลประเมินของคนอื่นไม่ได้</Notice>);
  const target = subject ? Number(subject) : realMe;
  if (!Number.isInteger(target)) notFound();
  if (target !== realMe && !access.calibrator && !(await reportTree(realMe)).has(target))
    return shell(<Notice tone="warn">คุณเปิดดูได้เฉพาะผลของตัวเองและลูกทีมของคุณ</Notice>);
  if (!cycle.results_released_at && !access.calibrator)
    return shell(<Notice tone="warn">ผลรอบนี้ยังไม่ประกาศ — HR จะประกาศผลวันที่ {thaiDate(cycle.result_on)} และส่งอีเมลแจ้งพร้อมลิงก์ 🙏</Notice>);
  const [r, people] = await Promise.all([subjectResult(cycleId, target), peopleByIds([target])]);
  if (!r) return shell(<Notice tone="warn">รอบนี้ไม่มีผลประเมินของ{target === realMe ? "คุณ" : "คนนี้"} — อาจเพราะยังไม่เข้าเกณฑ์ หรือไม่มีใครส่งแบบประเมินให้</Notice>);
  const p = people.get(target);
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
