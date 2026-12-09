import Link from "next/link";
import { BarChart3, History as HistoryIcon } from "lucide-react";
import { getSql } from "@/lib/pg";
import { EmptyCard, ReviewShell } from "@/components/reviews/shell";
import { isLeadership, requireViewer } from "@/lib/review-360";

export const metadata = { title: "ประวัติการประเมิน · Performance 360" };
export const dynamic = "force-dynamic";

/**
 * Closed cycles. Results are released to leadership only (admin + executive), as in the HR app:
 * they see every closed cycle with their own overall score and a link to everyone's results.
 * Everyone else sees the closed rounds they took part in, without scores.
 */
export default async function ReviewHistoryPage() {
  const viewer = await requireViewer();
  const leadership = isLeadership(viewer);
  const rows = await getSql()<{ id: string; name: string; start_date: string; end_date: string; closed_at: string | null; released: boolean; mine: number | null; took_part: boolean }[]>`
    SELECT c.id::text, c.name, c.start_date::text, c.end_date::text, c.closed_at::text, (c.results_released_at IS NOT NULL) AS released,
           (SELECT overall_score::float8 FROM review_summaries s WHERE s.cycle_id = c.id AND s.subject_id = ${viewer.employeeId}) AS mine,
           EXISTS (SELECT 1 FROM review_assignments a WHERE a.cycle_id = c.id AND (a.reviewer_id = ${viewer.employeeId} OR a.subject_id = ${viewer.employeeId})) AS took_part
    FROM review_cycles c WHERE c.status = 'closed' AND NOT c.is_test
    ORDER BY c.end_date DESC`;
  const list = leadership ? rows : rows.filter((r) => r.took_part);

  return (
    <ReviewShell title="ประวัติการประเมิน" subtitle="รอบการประเมินที่ปิดไปแล้ว · เรียงจากล่าสุด" back={{ href: "/performance-360", label: "กลับไป Performance 360" }}>
      {!leadership && list.length > 0 && (
        <p className="rounded-2xl border border-border bg-surface px-4 py-3 text-xs text-text-secondary">ผลของคุณเปิดดูได้ตั้งแต่วันประกาศผลที่ HR กำหนด (หลัง Calibration) — ระบบจะส่งอีเมลแจ้งพร้อมลิงก์</p>
      )}
      {list.length === 0 ? (
        <EmptyCard icon={<HistoryIcon size={28} />} message="ยังไม่มีรอบประเมินที่ปิดไปแล้วสำหรับคุณ" />
      ) : (
        <ul className="space-y-3">
          {list.map((c) => {
            const inner = (
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold">{c.name}</p>
                  <p className="mt-0.5 text-[11px] text-text-secondary">
                    {c.start_date} → {c.end_date}
                    {c.closed_at && <> · ปิดเมื่อ {new Date(c.closed_at).toLocaleDateString("th-TH", { year: "numeric", month: "short", day: "numeric" })}</>}
                  </p>
                  {leadership && (
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-primary">
                      <BarChart3 size={11} /> ดูผลทุกคน
                    </p>
                  )}
                </div>
                {leadership && (
                  <div className="shrink-0 text-right">
                    <div className="text-3xl font-bold tabular-nums text-primary">{c.mine != null ? c.mine.toFixed(2) : "—"}</div>
                    <div className="text-[10px] text-text-secondary">ของคุณ / 5.00</div>
                  </div>
                )}
              </div>
            );
            return (
              <li key={c.id}>
                {!leadership && c.released ? (
                  <Link href={`/performance-360/result/${c.id}`} className="block rounded-2xl border border-border bg-surface p-5 transition-colors hover:border-primary/40">
                    {inner}
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-primary">
                      <BarChart3 size={11} /> ดูผลประเมินของฉัน
                    </p>
                  </Link>
                ) : leadership ? (
                  <Link href={`/performance-360/summary/${c.id}`} className="block rounded-2xl border border-border bg-surface p-5 transition-colors hover:border-primary/40">
                    {inner}
                  </Link>
                ) : (
                  <div className="rounded-2xl border border-border bg-surface p-5">{inner}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </ReviewShell>
  );
}
