import { redirect } from "next/navigation";
import { CheckCircle2, Clock } from "lucide-react";
import { getSql } from "@/lib/pg";
import { REVIEW_TYPE_LABEL_TH, type ReviewType } from "@/lib/review-constants";
import { getActiveCycle, getCycle, isRealAdmin, peopleByIds } from "@/lib/review-360";
import { Avatar, EmptyCard, ReviewShell } from "@/components/reviews/shell";

export const metadata = { title: "ความคืบหน้า · Performance 360" };
export const dynamic = "force-dynamic";

/** Admin tracker — who has finished every form and who still has pending ones (which subject / lens). */
export default async function ReviewProgressPage(props: { searchParams: Promise<{ cycle?: string }> }) {
  if (!(await isRealAdmin())) redirect("/");
  const { cycle: cycleParam } = await props.searchParams;
  const cycle = cycleParam ? await getCycle(cycleParam) : await getActiveCycle();
  const back = { href: "/performance-360/admin", label: "กลับไปจัดการรอบประเมิน" };

  if (!cycle) {
    return (
      <ReviewShell title="ความคืบหน้าการประเมิน" back={back}>
        <EmptyCard message="ยังไม่มีรอบประเมินที่เปิดอยู่" />
      </ReviewShell>
    );
  }

  const rows = await getSql()<{ reviewer_id: number; subject_id: number; review_type: ReviewType; submitted: boolean }[]>`
    SELECT reviewer_id::int, subject_id::int, review_type::text, (submitted_at IS NOT NULL) AS submitted
    FROM review_assignments WHERE cycle_id = ${cycle.id}`;
  const people = await peopleByIds(rows.flatMap((a) => [a.reviewer_id, a.subject_id]));
  const nameOf = (id: number) => people.get(id)?.name ?? "—";

  type Agg = { id: number; name: string; team: string | null; total: number; submitted: number; pending: { type: ReviewType; subject: string }[] };
  const byReviewer = new Map<number, Agg>();
  for (const a of rows) {
    let r = byReviewer.get(a.reviewer_id);
    if (!r) {
      r = { id: a.reviewer_id, name: nameOf(a.reviewer_id), team: people.get(a.reviewer_id)?.team_name ?? null, total: 0, submitted: 0, pending: [] };
      byReviewer.set(a.reviewer_id, r);
    }
    r.total += 1;
    if (a.submitted) r.submitted += 1;
    else r.pending.push({ type: a.review_type, subject: a.review_type === "self" ? "" : nameOf(a.subject_id) });
  }
  const reviewers = [...byReviewer.values()].sort((a, b) => b.total - b.submitted - (a.total - a.submitted) || a.name.localeCompare(b.name, "th"));
  const total = rows.length;
  const submitted = rows.filter((a) => a.submitted).length;
  const pct = total ? Math.round((submitted / total) * 100) : 0;
  const doneCount = reviewers.filter((r) => r.submitted === r.total).length;

  return (
    <ReviewShell title="ความคืบหน้าการประเมิน" back={back} cycle={cycle}>
      {total === 0 ? (
        <EmptyCard message="รอบนี้ยังไม่มีแบบประเมิน — ระบบจะสร้างให้เมื่อเลื่อนเข้าขั้น “กำลังประเมิน”" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="คนทำครบแล้ว" value={`${doneCount} / ${reviewers.length}`} />
            <Stat label="ฟอร์มที่ส่งแล้ว" value={`${submitted} / ${total}`} />
            <Stat label="คืบหน้ารวม" value={`${pct}%`} accent />
            <Stat label="ยังค้าง" value={`${total - submitted}`} />
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-border">
            <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
          </div>
          <div className="overflow-hidden rounded-2xl border border-border bg-surface">
            <div className="border-b border-border p-4">
              <h2 className="text-sm font-bold">รายคน — คนที่ค้างเยอะสุดขึ้นก่อน</h2>
            </div>
            <ul className="divide-y divide-border">
              {reviewers.map((r) => {
                const done = r.submitted === r.total;
                return (
                  <li key={r.id} className="p-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={r.name} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold">{r.name}</p>
                        <p className="truncate text-[11px] text-text-secondary">{r.team || "—"}</p>
                      </div>
                      <div className="shrink-0 text-xs font-bold tabular-nums text-text-secondary">
                        {r.submitted}/{r.total}
                      </div>
                      {done ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-green-50 px-1.5 py-0.5 text-[10px] font-bold text-green-700">
                          <CheckCircle2 size={11} /> ครบ
                        </span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-orange-50 px-1.5 py-0.5 text-[10px] font-bold text-orange-700">
                          <Clock size={11} /> เหลือ {r.total - r.submitted}
                        </span>
                      )}
                    </div>
                    {!done && (
                      <ul className="ml-12 mt-2 space-y-1">
                        {r.pending.map((p, i) => (
                          <li key={i} className="text-[11px] text-text-secondary">
                            • {REVIEW_TYPE_LABEL_TH[p.type]}
                            {p.subject ? ` → ${p.subject}` : ""}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
    </ReviewShell>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-text-secondary">{label}</p>
      <p className={`text-2xl font-bold tabular-nums ${accent ? "text-primary" : ""}`}>{value}</p>
    </div>
  );
}
