import Link from "next/link";
import { BarChart3, History as HistoryIcon, Users } from "lucide-react";
import { getSql } from "@/lib/pg";
import { Notice } from "@/components/perf-ui";
import { EmptyCard, ReviewShell } from "@/components/reviews/shell";
import { realAccess, reportTree, requireViewer } from "@/lib/review-360";

export const metadata = { title: "ประวัติการประเมิน · Performance 360" };
export const dynamic = "force-dynamic";

type Row = { id: string; name: string; start_date: string; end_date: string; closed_at: string | null; released: boolean; took_part: boolean };

/**
 * Closed rounds. HR + C-Level: every round with a link to everyone's results.
 * Everyone else (from the release date): their own result, plus their reports' (HR line) — no scores here.
 * Always the real login: "view as" never opens someone else's results unless you are HR / C-Level.
 */
export default async function ReviewHistoryPage() {
  const viewer = await requireViewer();
  const access = await realAccess();
  const shell = (children: React.ReactNode) => (
    <ReviewShell title="ประวัติการประเมิน" subtitle="รอบการประเมินที่ปิดไปแล้ว · เรียงจากล่าสุด" back={{ href: "/performance-360", label: "กลับไป Performance 360" }}>
      {children}
    </ReviewShell>
  );
  if (viewer.demoOf && !access.calibrator) return shell(<Notice tone="warn">โหมดดูแทนเปิดดูผลประเมินของคนอื่นไม่ได้</Notice>);
  const me = access.calibrator ? viewer.employeeId : (access.employeeId ?? viewer.employeeId);

  const rows = await getSql()<Row[]>`
    SELECT c.id::text, c.name, c.start_date::text, c.end_date::text, c.closed_at::text, (c.results_released_at IS NOT NULL) AS released,
           EXISTS (SELECT 1 FROM review_assignments a WHERE a.cycle_id = c.id AND (a.reviewer_id = ${me} OR a.subject_id = ${me})) AS took_part
    FROM review_cycles c WHERE c.status = 'closed' AND NOT c.is_test
    ORDER BY c.end_date DESC`;

  if (access.calibrator) {
    return shell(
      rows.length === 0 ? (
        <EmptyCard icon={<HistoryIcon size={28} />} message="ยังไม่มีรอบประเมินที่ปิดไปแล้ว" />
      ) : (
        <ul className="space-y-3">
          {rows.map((c) => (
            <li key={c.id}>
              <Link href={`/performance-360/summary/${c.id}`} className="block rounded-2xl border border-border bg-surface p-5 transition-colors hover:border-primary/40">
                <Head c={c} />
                <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-primary">
                  <BarChart3 size={11} /> ดูผลทุกคน (HR / C-Level) {c.released ? "· ประกาศผลแล้ว" : "· ยังไม่ประกาศผล"}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      ),
    );
  }

  const tree = await reportTree(me);
  const list = rows.filter((r) => r.took_part || tree.size > 0);
  const team = tree.size
    ? await getSql()<{ cycle_id: string; id: number; name: string }[]>`
        SELECT s.cycle_id::text, e.id::int, e.name FROM review_summaries s JOIN employees e ON e.id = s.subject_id
        WHERE s.subject_id = ANY(${[...tree]}::bigint[]) ORDER BY e.name`
    : [];

  return shell(
    <>
      <p className="rounded-2xl border border-border bg-surface px-4 py-3 text-xs text-text-secondary">
        ผลเปิดดูได้ตั้งแต่วันประกาศผลที่ HR กำหนด (หลัง Calibration) — คุณเห็นผลของตัวเอง{tree.size ? " และของลูกทีม" : ""} · ระบบจะส่งอีเมลแจ้งพร้อมลิงก์
      </p>
      {list.length === 0 ? (
        <EmptyCard icon={<HistoryIcon size={28} />} message="ยังไม่มีรอบประเมินที่ปิดไปแล้วสำหรับคุณ" />
      ) : (
        <ul className="space-y-3">
          {list.map((c) => {
            const mine = team.filter((t) => t.cycle_id === c.id);
            return (
              <li key={c.id} className="rounded-2xl border border-border bg-surface p-5">
                <Head c={c} />
                {!c.released ? (
                  <p className="mt-1 text-[11px] text-text-secondary">ยังไม่ประกาศผล</p>
                ) : (
                  <div className="mt-2 space-y-2">
                    {c.took_part && (
                      <Link href={`/performance-360/result/${c.id}`} className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline">
                        <BarChart3 size={12} /> ดูผลประเมินของฉัน
                      </Link>
                    )}
                    {mine.length > 0 && (
                      <div>
                        <p className="mb-1 inline-flex items-center gap-1 text-[11px] font-bold text-text-secondary">
                          <Users size={11} /> ผลของลูกทีม ({mine.length})
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {mine.map((t) => (
                            <Link key={t.id} href={`/performance-360/result/${c.id}?subject=${t.id}`} className="rounded-full border border-border px-2.5 py-1 text-xs hover:border-primary/50">
                              {t.name}
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>,
  );
}

function Head({ c }: { c: Row }) {
  return (
    <>
      <p className="text-sm font-bold">{c.name}</p>
      <p className="mt-0.5 text-[11px] text-text-secondary">
        {c.start_date} → {c.end_date}
        {c.closed_at && <> · ปิดเมื่อ {new Date(c.closed_at).toLocaleDateString("th-TH", { year: "numeric", month: "short", day: "numeric" })}</>}
      </p>
    </>
  );
}
