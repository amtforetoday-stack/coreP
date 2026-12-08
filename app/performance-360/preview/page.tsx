import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { getSql } from "@/lib/pg";
import { REVIEWER_LABEL_TH, REVIEW_TYPE_COLOR, type ReviewType } from "@/lib/review-constants";
import { getActiveCycle, getCycle, isRealAdmin, peopleByIds } from "@/lib/review-360";
import { EmptyCard, ReviewShell } from "@/components/reviews/shell";

export const metadata = { title: "พรีวิวคะแนนสด · Performance 360" };
export const dynamic = "force-dynamic";

const n = (v: number | null) => (v == null ? "—" : v.toFixed(2));

/**
 * Admin-only LIVE preview of an in-progress cycle: running per-subject scores (submitted forms only)
 * and a reviewer-quality table to catch low-effort reviews before the cycle is closed.
 * ?subject=id → every comment / written answer that person received, with reviewer names.
 */
export default async function ReviewPreviewPage(props: { searchParams: Promise<{ subject?: string; cycle?: string }> }) {
  if (!(await isRealAdmin())) redirect("/");
  const { subject: subjectParam, cycle: cycleParam } = await props.searchParams;
  const cycle = cycleParam ? await getCycle(cycleParam) : await getActiveCycle();
  const back = { href: "/performance-360/admin", label: "กลับไปจัดการรอบประเมิน" };
  if (!cycle) {
    return (
      <ReviewShell title="พรีวิวคะแนนสด" back={back}>
        <EmptyCard message="ยังไม่มีรอบประเมินที่เปิดอยู่" />
      </ReviewShell>
    );
  }
  const sql = getSql();
  const listHref = `/performance-360/preview${cycleParam ? `?cycle=${cycle.id}` : ""}`;

  if (subjectParam) {
    const subjectId = Number(subjectParam);
    if (!Number.isInteger(subjectId)) notFound();
    const items = await sql<{ review_type: ReviewType; reviewer_id: number; prompt_th: string | null; sort_order: number | null; question_type: string | null; rating: number | null; body: string }[]>`
      SELECT ra.review_type::text, ra.reviewer_id::int, q.prompt_th, q.sort_order, q.question_type::text, ans.rating,
             coalesce(nullif(btrim(ans.text_answer), ''), btrim(ans.comment)) AS body
      FROM review_assignments ra
      JOIN review_answers ans ON ans.assignment_id = ra.id
      LEFT JOIN review_questions q ON q.id = ans.question_id
      WHERE ra.cycle_id = ${cycle.id} AND ra.subject_id = ${subjectId} AND ra.submitted_at IS NOT NULL
        AND (btrim(coalesce(ans.comment, '')) <> '' OR btrim(coalesce(ans.text_answer, '')) <> '')
      ORDER BY q.sort_order NULLS LAST`;
    const people = await peopleByIds([subjectId, ...items.map((i) => i.reviewer_id)]);
    const qual: QualItem[] = items.map((i) => ({
      type: i.review_type,
      reviewer: people.get(i.reviewer_id)?.name ?? "—",
      prompt: i.prompt_th ?? "",
      isText: i.question_type === "text",
      rating: i.rating,
      body: i.body,
    }));
    return (
      <ReviewShell title="พรีวิวคะแนนสด" back={back} cycle={cycle} wide>
        <Link href={listHref} className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-foreground">
          <ArrowLeft size={13} /> กลับไปตารางคะแนน
        </Link>
        <div className="rounded-2xl border border-border bg-surface p-5">
          <h2 className="mb-1 text-lg font-bold">{people.get(subjectId)?.name ?? "—"}</h2>
          <p className="text-[11px] text-text-secondary">ข้อความที่ได้รับ · แสดงชื่อผู้ประเมินเพื่อ calibration (admin เท่านั้น)</p>
        </div>
        <Section title="คำตอบพิมพ์ตอบ" items={qual.filter((i) => i.isText)} />
        <Section title="คอมเมนต์ประกอบคะแนน" items={qual.filter((i) => !i.isText)} showRating />
        {qual.length === 0 && <EmptyCard message="ยังไม่มีข้อความ/คอมเมนต์สำหรับคนนี้" />}
      </ReviewShell>
    );
  }

  const [scores, quality] = await Promise.all([
    sql<{ subject_id: number; reviewers_done: number; self_avg: number | null; downward_avg: number | null; upward_avg: number | null; peer_avg: number | null; overall: number | null }[]>`
      SELECT subject_id::int, reviewers_done, self_avg::float8, downward_avg::float8, upward_avg::float8, peer_avg::float8, overall::float8
      FROM public.review_live_subject_scores(${cycle.id}::uuid)`,
    sql<{ reviewer_id: number; forms_submitted: number; avg_given: number | null; min_given: number | null; max_given: number | null; comment_count: number; scale_count: number }[]>`
      SELECT reviewer_id::int, forms_submitted, avg_given::float8, min_given, max_given, comment_count, scale_count
      FROM public.review_live_reviewer_quality(${cycle.id}::uuid)`,
  ]);
  const people = await peopleByIds([...scores.map((s) => s.subject_id), ...quality.map((q) => q.reviewer_id)]);
  const nameOf = (id: number) => people.get(id)?.name ?? "—";
  const subjectRows = scores.map((s) => ({ ...s, name: nameOf(s.subject_id) })).sort((a, b) => (b.overall ?? 0) - (a.overall ?? 0));
  const reviewerRows = quality
    // Same score on every question = strong signal of click-through.
    .map((q) => ({ ...q, name: nameOf(q.reviewer_id), flat: q.min_given != null && q.min_given === q.max_given }))
    .sort((a, b) => (a.avg_given ?? 0) - (b.avg_given ?? 0));
  const th = "p-3 text-right";
  const td = "p-3 text-right tabular-nums text-text-secondary";

  return (
    <ReviewShell title="พรีวิวคะแนนสด" back={back} cycle={cycle} wide>
      <div className="rounded-2xl border border-orange-100 bg-orange-50 px-4 py-2.5 text-[11px] text-orange-800">
        🔒 พรีวิวสด (admin เท่านั้น) — คำนวณจากแบบประเมินที่ <strong>ส่งแล้ว</strong> เท่านั้น ยังไม่ใช่ผลสุดท้าย · overall ถ่วง หัวหน้า 60 / ลูกน้อง+เพื่อน 30 / ตัวเอง 10
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="border-b border-border p-4">
          <h2 className="text-sm font-bold">คะแนนสดรายคน (เรียงจากสูงสุด)</h2>
          <p className="mt-0.5 text-[11px] text-text-secondary">คลิกชื่อเพื่อดูคอมเมนต์ + คำตอบพิมพ์ทั้งหมดที่คนนั้นได้รับ</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-[10px] font-bold uppercase tracking-wider text-text-secondary">
                <th className="p-3 text-left">คน</th>
                <th className={th}>Overall</th>
                <th className={th}>ตัวเอง</th>
                <th className={th}>หัวหน้า</th>
                <th className={th}>ลูกน้อง</th>
                <th className={th}>เพื่อน</th>
                <th className={th}>ผู้ประเมินที่ส่งแล้ว</th>
              </tr>
            </thead>
            <tbody>
              {subjectRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-sm text-text-secondary">ยังไม่มีใครส่งผลประเมิน</td>
                </tr>
              ) : (
                subjectRows.map((r) => (
                  <tr key={r.subject_id} className="border-b border-border last:border-0 hover:bg-background">
                    <td className="max-w-[180px] truncate p-3 font-bold">
                      <Link href={`/performance-360/preview?subject=${r.subject_id}${cycleParam ? `&cycle=${cycle.id}` : ""}`} className="text-primary underline-offset-2 hover:underline">
                        {r.name}
                      </Link>
                    </td>
                    <td className="p-3 text-right font-bold tabular-nums text-primary">{n(r.overall)}</td>
                    <td className={td}>{n(r.self_avg)}</td>
                    <td className={td}>{n(r.downward_avg)}</td>
                    <td className={td}>{n(r.upward_avg)}</td>
                    <td className={td}>{n(r.peer_avg)}</td>
                    <td className={td}>{r.reviewers_done}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="border-b border-border p-4">
          <h2 className="text-sm font-bold">คุณภาพผู้ประเมิน (เรียงตามค่าเฉลี่ยที่ให้)</h2>
          <p className="mt-0.5 text-[11px] text-text-secondary">⚠️ = ให้คะแนนเท่ากันทุกข้อ (อาจกดผ่าน ๆ)</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-[10px] font-bold uppercase tracking-wider text-text-secondary">
                <th className="p-3 text-left">ผู้ประเมิน</th>
                <th className={th}>ฟอร์ม</th>
                <th className={th}>เฉลี่ยที่ให้</th>
                <th className={th}>ช่วง</th>
                <th className={th}>คอมเมนต์</th>
              </tr>
            </thead>
            <tbody>
              {reviewerRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-sm text-text-secondary">ยังไม่มีใครส่งผลประเมิน</td>
                </tr>
              ) : (
                reviewerRows.map((r) => (
                  <tr key={r.reviewer_id} className="border-b border-border last:border-0">
                    <td className="max-w-[180px] truncate p-3 font-bold">
                      <span className="inline-flex items-center gap-1">
                        {r.flat && <AlertTriangle size={12} className="shrink-0 text-orange-500" />}
                        {r.name}
                      </span>
                    </td>
                    <td className={td}>{r.forms_submitted}</td>
                    <td className="p-3 text-right font-bold tabular-nums">{n(r.avg_given)}</td>
                    <td className={td}>
                      {r.min_given ?? "—"}–{r.max_given ?? "—"}
                    </td>
                    <td className={td}>
                      {r.comment_count}/{r.scale_count}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </ReviewShell>
  );
}

type QualItem = { type: ReviewType; reviewer: string; prompt: string; isText: boolean; rating: number | null; body: string };

/** Qualitative items grouped by question prompt. */
function Section({ title, items, showRating }: { title: string; items: QualItem[]; showRating?: boolean }) {
  if (items.length === 0) return null;
  const groups = new Map<string, QualItem[]>();
  for (const it of items) groups.set(it.prompt, [...(groups.get(it.prompt) ?? []), it]);
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-surface">
      <div className="border-b border-border p-4">
        <h2 className="text-sm font-bold">{title}</h2>
      </div>
      <div className="divide-y divide-border">
        {[...groups.entries()].map(([prompt, list]) => (
          <div key={prompt} className="space-y-2.5 p-4">
            {prompt && <p className="text-[11px] font-bold text-text-secondary">{prompt}</p>}
            {list.map((it, i) => (
              <div key={i} className="flex gap-2.5">
                <div className="flex w-24 shrink-0 flex-col items-start gap-1">
                  <span className={`h-fit shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${REVIEW_TYPE_COLOR[it.type]}`}>{REVIEWER_LABEL_TH[it.type]}</span>
                  <span className="break-words text-[11px] font-medium leading-tight text-text-secondary">{it.reviewer}</span>
                </div>
                <div className="flex-1 whitespace-pre-wrap break-words text-sm">
                  {showRating && it.rating != null && <span className="mr-1.5 font-bold tabular-nums text-primary">[{it.rating}]</span>}
                  {it.body}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
