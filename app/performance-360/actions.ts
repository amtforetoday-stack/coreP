"use server";

import { revalidatePath } from "next/cache";
import { getSql } from "@/lib/pg";
import { syncHireDatesFromHr } from "@/lib/hire-date-sync";
import { peerSets, runPeerBot } from "@/lib/peer-bot";
import { getSession } from "@/lib/auth";
import { getViewer, type Viewer } from "@/lib/demo";
import { analyzeReviewComment, aiReviewConfigured, type AiReviewAnalysis } from "@/lib/ai-review";
import {
  CURATE_TARGET,
  PEER_REVIEW_MAX,
  PEER_PICK_CAP,
  PEER_TOTAL,
  PHASE_ORDER,
  SAME_TEAM_MAX,
  formKeyFor,
  type Rating,
} from "@/lib/review-constants";
import {
  DEMO_READ_ONLY,
  eligiblePeople,
  getAssignment,
  getCycle,
  isEligible,
  isLeadership,
  peopleByIds,
} from "@/lib/review-360";
import { formQuestions, subjectProfile } from "@/lib/review-questions";

/**
 * Performance 360 server actions (port of the HR app's reviews/actions.ts).
 * Core P has no RLS, so every action checks the caller itself:
 *   - admin-only actions use the real login (getSession, role admin)
 *   - everything else uses getViewer(); "view as" is read-only (writes refused)
 */

const BASE = "/performance-360";
const ADMIN = "/performance-360/admin";

function revalidateAll() {
  revalidatePath(BASE, "layout");
}

async function requireAdmin(): Promise<{ employeeId: number | null }> {
  const s = await getSession();
  if (!s || s.role !== "admin") throw new Error("Admin only.");
  return { employeeId: s.employeeId ?? null };
}

/** The signed-in person acting for themselves (not "view as"). */
async function requireActor(): Promise<{ employeeId: number; role: Viewer["role"] }> {
  const v = await getViewer();
  if (!v) throw new Error("กรุณาเข้าสู่ระบบ");
  if (v.demoOf) throw new Error(DEMO_READ_ONLY);
  let employeeId = v.employeeId;
  if (!employeeId) {
    const [e] = await getSql()<{ id: number }[]>`SELECT id::int FROM employees WHERE lower(email) = lower(${v.email}) LIMIT 1`;
    employeeId = e?.id ?? null;
  }
  if (!employeeId) throw new Error("ไม่พบข้อมูลพนักงานของคุณ");
  return { employeeId, role: v.role };
}

const str = (fd: FormData, k: string) => ((fd.get(k) as string | null) ?? "").trim();

// ---------------------------------------------------------------------------
// Cycles (admin)
// ---------------------------------------------------------------------------

export async function createReviewCycle(fd: FormData) {
  const { employeeId } = await requireAdmin();
  const name = str(fd, "name");
  const start = str(fd, "start_date");
  const end = str(fd, "end_date");
  const cutoff = str(fd, "probation_cutoff_date");
  const notes = str(fd, "notes");
  if (!name) throw new Error("กรุณาใส่ชื่อรอบ");
  if (!start || !end) throw new Error("กรุณาใส่วันเริ่มและวันสิ้นสุด");
  if (end < start) throw new Error("วันสิ้นสุดต้องไม่ก่อนวันเริ่ม");
  if (!cutoff) throw new Error("กรุณาใส่วันตัดผ่านทดลองงาน — เฉพาะคนที่ผ่านทดลองงานภายในวันนี้จะเข้าร่วมรอบ");
  await getSql()`
    INSERT INTO review_cycles (name, start_date, end_date, probation_cutoff_date, notes, status, created_by)
    VALUES (${name}, ${start}::date, ${end}::date, ${cutoff}::date, ${notes || null}, 'draft', ${employeeId})`;
  revalidateAll();
}

/** draft → active / peer_pick. Runs peer auto-match for people with collaboration data. */
export async function activateReviewCycle(fd: FormData) {
  await requireAdmin();
  const id = str(fd, "id");
  const cycle = await getCycle(id);
  if (!cycle) throw new Error("ไม่พบรอบนี้");
  if (cycle.status !== "draft") throw new Error("เปิดได้เฉพาะรอบที่เป็น draft");
  if (!cycle.probation_cutoff_date) throw new Error("ตั้งวันตัดผ่านทดลองงานก่อนเปิดรอบ");
  await syncHireDatesFromHr();
  const sql = getSql();
  const [other] = await sql<{ name: string }[]>`
    SELECT name FROM review_cycles WHERE status = 'active' AND NOT is_test AND id <> ${id} LIMIT 1`;
  if (other) throw new Error(`มีรอบ "${other.name}" เปิดอยู่แล้ว — ปิดรอบนั้นก่อน`);
  await sql`
    UPDATE review_cycles SET status = 'active', phase = 'peer_curate', activated_at = now(),
      peer_pick_started_at = now(), peer_curate_started_at = now(), updated_at = now()
    WHERE id = ${id} AND status = 'draft'`;
  // Bot proposes 3 peers per person from ClickUp; managers confirm / fill the gaps.
  try {
    await runPeerBot(id);
  } catch (e) {
    console.error("[reviews] peer bot failed:", e instanceof Error ? e.message : e);
  }
  revalidateAll();
}

/** Admin: re-sync ClickUp and re-propose peers for everyone a manager hasn't confirmed yet. */
export async function rerunPeerBot(fd: FormData) {
  await requireAdmin();
  const id = str(fd, "id");
  const cycle = await getCycle(id);
  if (!cycle || cycle.status !== "active" || cycle.phase !== "peer_curate") throw new Error("รัน Bot ได้เฉพาะช่วงหัวหน้าคอนเฟิร์ม peer");
  await runPeerBot(id);
  revalidateAll();
}

/** peer_pick → peer_curate → in_review. Entering in_review creates every review form. */
export async function advanceCyclePhase(fd: FormData) {
  await requireAdmin();
  const id = str(fd, "id");
  const cycle = await getCycle(id);
  if (!cycle) throw new Error("ไม่พบรอบนี้");
  if (cycle.status !== "active" || !cycle.phase) throw new Error("เลื่อนขั้นได้เฉพาะรอบที่เปิดอยู่");
  const idx = PHASE_ORDER.indexOf(cycle.phase);
  if (idx < 0 || idx === PHASE_ORDER.length - 1) throw new Error("อยู่ขั้นสุดท้ายแล้ว — ใช้ปุ่มปิดรอบแทน");
  const next = PHASE_ORDER[idx + 1];
  if (next === "in_review") {
    await syncHireDatesFromHr();
    const people = await eligiblePeople(id);
    const { effective } = await peerSets(id);
    const short = people.filter((p) => (effective.get(p.id)?.length ?? 0) < Math.min(CURATE_TARGET, people.length - 1));
    if (short.length)
      throw new Error(`ยังมี ${short.length} คนที่ peer ไม่ครบ ${CURATE_TARGET} คน (${short.slice(0, 5).map((p) => p.name).join(", ")}${short.length > 5 ? " …" : ""}) — ให้หัวหน้าเลือกเพิ่มก่อน`);
  }
  const sql = getSql();

  await sql.begin(async (tx) => {
    if (next === "peer_curate") {
      await tx`UPDATE review_cycles SET phase = 'peer_curate', peer_curate_started_at = now(), updated_at = now() WHERE id = ${id}`;
      // People with no manager have nobody to curate for them: their own picks are final.
      await tx`
        DELETE FROM peer_selections ps USING employees e
        WHERE ps.cycle_id = ${id} AND ps.source = 'manager_pick' AND e.id = ps.subject_id
          AND (e.supervisor_id IS NULL OR e.supervisor_id = e.id)`;
      await tx`
        INSERT INTO peer_selections (cycle_id, subject_id, peer_id, source)
        SELECT ps.cycle_id, ps.subject_id, ps.peer_id, 'manager_pick'
        FROM peer_selections ps JOIN employees e ON e.id = ps.subject_id
        WHERE ps.cycle_id = ${id} AND ps.source = 'employee_pick'
          AND (e.supervisor_id IS NULL OR e.supervisor_id = e.id)
        ON CONFLICT DO NOTHING`;
    } else {
      await tx`UPDATE review_cycles SET phase = 'in_review', in_review_started_at = now(), updated_at = now() WHERE id = ${id}`;
      await tx`SELECT public.generate_assignments_for_cycle(${id}::uuid)`;
    }
  });
  revalidateAll();
}

/** Admin escape hatch — one step back. Refused once any review form was submitted. */
export async function rewindCyclePhase(fd: FormData) {
  await requireAdmin();
  const id = str(fd, "id");
  const cycle = await getCycle(id);
  if (!cycle || cycle.status !== "active" || !cycle.phase) throw new Error("ย้อนขั้นได้เฉพาะรอบที่เปิดอยู่");
  const idx = PHASE_ORDER.indexOf(cycle.phase);
  if (idx <= 0 || cycle.phase === "peer_curate") throw new Error("ย้อนกลับไม่ได้ — ใช้ปุ่มรัน Bot ใหม่แทน");
  const sql = getSql();
  if (cycle.phase === "in_review") {
    const [r] = await sql<{ n: number }[]>`
      SELECT count(*)::int AS n FROM review_assignments WHERE cycle_id = ${id} AND submitted_at IS NOT NULL`;
    if ((r?.n ?? 0) > 0) throw new Error("มีคนส่งแบบประเมินแล้ว — ย้อนขั้นไม่ได้");
  }
  await sql`UPDATE review_cycles SET phase = ${PHASE_ORDER[idx - 1]}::review_cycle_phase, updated_at = now() WHERE id = ${id}`;
  revalidateAll();
}

/** in_review → closed; computes every subject's summary. */
export async function closeReviewCycle(fd: FormData) {
  await requireAdmin();
  const id = str(fd, "id");
  const cycle = await getCycle(id);
  if (!cycle || cycle.status !== "active" || cycle.phase !== "in_review") {
    throw new Error("ปิดได้เฉพาะรอบที่อยู่ในขั้นกำลังประเมิน");
  }
  const sql = getSql();
  await sql`
    UPDATE review_cycles SET status = 'closed', phase = NULL, closed_at = now(), updated_at = now()
    WHERE id = ${id} AND status = 'active'`;
  try {
    await sql`SELECT public.compute_cycle_summaries(${id}::uuid)`;
  } catch (e) {
    // The cycle is closed either way; admin can press Recompute.
    console.error("[reviews] compute_cycle_summaries failed:", e instanceof Error ? e.message : e);
  }
  // Results are for leadership only — no notification to the people reviewed.
  revalidateAll();
}

export async function recomputeCycleSummaries(fd: FormData) {
  await requireAdmin();
  const id = str(fd, "id");
  await getSql()`SELECT public.compute_cycle_summaries(${id}::uuid)`;
  revalidateAll();
}

/** Delete a draft cycle (legacy test cycles can be removed in any state). */
export async function deleteReviewCycle(fd: FormData) {
  await requireAdmin();
  const id = str(fd, "id");
  await getSql()`DELETE FROM review_cycles WHERE id = ${id} AND (status = 'draft' OR is_test)`;
  revalidateAll();
}

// ---------------------------------------------------------------------------
// Peer picks (employee)
// ---------------------------------------------------------------------------

/**
 * Save my 5 peer reviewers (replace semantics). Rules: peer_pick phase, I am eligible, every peer is
 * eligible and not me, at most 3 from my own team, and nobody new beyond the cap of 5 pickers.
 */
export async function submitPeerPicks(cycleId: string, peerIds: number[]): Promise<{ ok: boolean; error?: string }> {
  try {
    const me = await requireActor();
    const cycle = await getCycle(cycleId);
    if (!cycle || cycle.is_test) return { ok: false, error: "ไม่พบรอบนี้" };
    if (cycle.status !== "active" || cycle.phase !== "peer_pick") return { ok: false, error: "เลือก peer ได้เฉพาะช่วงเลือก peer" };
    if (!(await isEligible(me.employeeId, cycleId))) return { ok: false, error: "คุณยังไม่เข้าเกณฑ์รอบนี้" };

    const unique = [...new Set(peerIds.map(Number))].filter((n) => Number.isInteger(n) && n > 0);
    if (unique.includes(me.employeeId)) return { ok: false, error: "เลือกตัวเองไม่ได้" };

    const sql = getSql();
    const prev = await sql<{ peer_id: number; auto_matched: boolean }[]>`
      SELECT peer_id::int, auto_matched FROM peer_selections
      WHERE cycle_id = ${cycleId} AND subject_id = ${me.employeeId} AND source = 'employee_pick'`;
    if (prev.some((p) => p.auto_matched)) return { ok: false, error: "ระบบจับ peer ให้คุณแล้ว ไม่ต้องเลือกเอง" };

    const pool = (await eligiblePeople(cycleId)).filter((p) => p.id !== me.employeeId);
    const byId = new Map(pool.map((p) => [p.id, p]));
    const target = Math.min(PEER_TOTAL, pool.length);
    if (unique.length !== target) return { ok: false, error: `กรุณาเลือกให้ครบ ${target} คน` };

    const mine = (await peopleByIds([me.employeeId])).get(me.employeeId);
    const sameTeam = unique.filter((id) => mine?.team_id && byId.get(id)?.team_id === mine.team_id).length;
    if (sameTeam > SAME_TEAM_MAX) return { ok: false, error: `เลือกคนในทีมเดียวกันได้ไม่เกิน ${SAME_TEAM_MAX} คน` };

    const prevSet = new Set(prev.map((p) => p.peer_id));
    for (const peerId of unique.filter((id) => !prevSet.has(id))) {
      const p = byId.get(peerId);
      if (!p) return { ok: false, error: "มีคนที่เลือกไม่เข้าเกณฑ์รอบนี้" };
      const [c] = await sql<{ n: number }[]>`SELECT public.peer_pick_count(${cycleId}::uuid, ${peerId}) AS n`;
      if ((c?.n ?? 0) >= PEER_PICK_CAP) {
        return { ok: false, error: `${p.name} ถูกเลือกครบ ${PEER_PICK_CAP} คนแล้ว — กรุณาเลือกคนอื่น` };
      }
    }

    await sql.begin(async (tx) => {
      await tx`DELETE FROM peer_selections WHERE cycle_id = ${cycleId} AND subject_id = ${me.employeeId} AND source = 'employee_pick'`;
      for (const peerId of unique) {
        await tx`
          INSERT INTO peer_selections (cycle_id, subject_id, peer_id, source, created_by)
          VALUES (${cycleId}, ${me.employeeId}, ${peerId}, 'employee_pick', ${me.employeeId})`;
      }
    });
    revalidateAll();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "บันทึกไม่สำเร็จ" };
  }
}

// ---------------------------------------------------------------------------
// Manager curation — narrow 5 → 3 (or replace)
// ---------------------------------------------------------------------------

/** The subject's direct manager, or leadership (admin / executive) for anyone. */
export async function submitManagerCuration(
  cycleId: string,
  subjectId: number,
  peerIds: number[],
): Promise<{ ok: boolean; error?: string }> {
  try {
    const me = await requireActor();
    const cycle = await getCycle(cycleId);
    if (!cycle || cycle.is_test) return { ok: false, error: "ไม่พบรอบนี้" };
    if (cycle.status !== "active" || cycle.phase !== "peer_curate") return { ok: false, error: "คัด peer ได้เฉพาะช่วงหัวหน้าคัด peer" };

    const subject = (await peopleByIds([subjectId])).get(subjectId);
    if (!subject) return { ok: false, error: "ไม่พบพนักงานคนนี้" };
    if (subject.supervisor_id !== me.employeeId && !isLeadership(me)) {
      return { ok: false, error: "คุณคัด peer ให้คนนี้ไม่ได้" };
    }
    if (subject.id === me.employeeId) return { ok: false, error: "คัด peer ให้ตัวเองไม่ได้" };
    if (!(await isEligible(subjectId, cycleId))) return { ok: false, error: "คนนี้ไม่เข้าเกณฑ์รอบนี้" };

    const pool = new Map((await eligiblePeople(cycleId)).filter((p) => p.id !== subjectId).map((p) => [p.id, p]));
    const unique = [...new Set(peerIds.map(Number))];
    const target = Math.min(CURATE_TARGET, pool.size);
    if (unique.length !== target) return { ok: false, error: `ต้องเลือก ${target} คนพอดี` };
    if (unique.includes(subjectId)) return { ok: false, error: "peer ต้องไม่ใช่ตัวพนักงานเอง" };
    if (unique.some((id) => !pool.has(id))) return { ok: false, error: "มีคนที่เลือกไม่เข้าเกณฑ์รอบนี้" };
    const related = unique.find((id) => id === subject.supervisor_id || pool.get(id)?.supervisor_id === subjectId);
    if (related) return { ok: false, error: `${pool.get(related)?.name} เป็นหัวหน้า/ลูกน้องของคนนี้อยู่แล้ว — เลือกคนอื่น` };
    const { loadOf } = await peerSets(cycleId);
    const full = unique.find((id) => loadOf(id, subjectId) >= PEER_REVIEW_MAX);
    if (full) return { ok: false, error: `${pool.get(full)?.name} ต้องประเมิน peer ครบ ${PEER_REVIEW_MAX} คนแล้ว — เลือกคนอื่น` };

    await getSql().begin(async (tx) => {
      await tx`DELETE FROM peer_selections WHERE cycle_id = ${cycleId} AND subject_id = ${subjectId} AND source = 'manager_pick'`;
      for (const peerId of unique) {
        await tx`
          INSERT INTO peer_selections (cycle_id, subject_id, peer_id, source, created_by)
          VALUES (${cycleId}, ${subjectId}, ${peerId}, 'manager_pick', ${me.employeeId})`;
      }
    });
    revalidateAll();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "บันทึกไม่สำเร็จ" };
  }
}

// ---------------------------------------------------------------------------
// Answers
// ---------------------------------------------------------------------------

async function loadEditableAssignment(assignmentId: string, employeeId: number) {
  const a = await getAssignment(assignmentId);
  if (!a) throw new Error("ไม่พบแบบประเมินนี้");
  if (a.reviewer_id !== employeeId) throw new Error("แบบประเมินนี้ไม่ใช่ของคุณ");
  if (a.submitted_at) throw new Error("ส่งแบบประเมินนี้ไปแล้ว");
  const cycle = await getCycle(a.cycle_id);
  if (!cycle || cycle.status !== "active" || cycle.phase !== "in_review") {
    throw new Error("บันทึกคำตอบได้เฉพาะช่วงกำลังประเมิน");
  }
  return a;
}

async function jdFor(jobTitle: string | null): Promise<string | null> {
  if (!jobTitle) return null;
  const [jd] = await getSql()<{ description: string; responsibilities: string; requirements: string }[]>`
    SELECT description, responsibilities, requirements FROM job_descriptions
    WHERE lower(job_title) = lower(${jobTitle}) AND active LIMIT 1`;
  if (!jd) return null;
  return [
    jd.description,
    jd.responsibilities && `Responsibilities:\n${jd.responsibilities}`,
    jd.requirements && `Requirements:\n${jd.requirements}`,
  ].filter(Boolean).join("\n\n");
}

/** Keep "no key" results out of the DB so a later backfill can still analyse the answer. */
const storableAi = (ai: AiReviewAnalysis | null) => (ai && ai.skipped_reason !== "no_api_key" ? ai : null);

export async function saveScaleAnswer(
  assignmentId: string,
  questionId: string,
  rating: Rating | null,
  comment: string | null,
  notSeen = false,
): Promise<{ ok: true; ai: AiReviewAnalysis | null }> {
  const me = await requireActor();
  const a = await loadEditableAssignment(assignmentId, me.employeeId);
  const sql = getSql();
  const [q] = await sql<{ prompt_th: string; question_type: string }[]>`
    SELECT prompt_th, question_type FROM review_questions WHERE id = ${questionId} AND active`;
  if (!q || q.question_type !== "scale") throw new Error("ไม่พบคำถามนี้");
  if (notSeen) {
    // "ไม่ได้เห็น" — no rating, left out of every score.
    await sql`
      INSERT INTO review_answers (assignment_id, question_id, rating, comment, text_answer, not_seen)
      VALUES (${assignmentId}, ${questionId}, NULL, NULL, NULL, true)
      ON CONFLICT (assignment_id, question_id) DO UPDATE
        SET rating = NULL, comment = NULL, text_answer = NULL, ai_analysis = NULL, not_seen = true`;
    return { ok: true, ai: null };
  }
  if (rating == null || !Number.isInteger(rating) || rating < 1 || rating > 5) throw new Error("คะแนนต้องเป็น 1–5");
  const trimmed = (comment ?? "").trim();

  let ai: AiReviewAnalysis | null = null;
  if (trimmed && aiReviewConfigured()) {
    const subject = (await peopleByIds([a.subject_id])).get(a.subject_id);
    ai = await analyzeReviewComment({
      competencyName: q.prompt_th,
      jd: await jdFor(subject?.job_title ?? null),
      rating,
      comment: trimmed,
      subjectRole: subject?.job_title ?? null,
    });
  }
  const stored = storableAi(ai);
  await sql`
    INSERT INTO review_answers (assignment_id, question_id, rating, comment, text_answer, ai_analysis, not_seen)
    VALUES (${assignmentId}, ${questionId}, ${rating}, ${trimmed || null}, NULL, ${stored ? sql.json(stored) : null}, false)
    ON CONFLICT (assignment_id, question_id) DO UPDATE
      SET rating = EXCLUDED.rating, comment = EXCLUDED.comment, text_answer = NULL, ai_analysis = EXCLUDED.ai_analysis, not_seen = false`;
  return { ok: true, ai: stored };
}

export async function saveTextAnswer(assignmentId: string, questionId: string, text: string | null): Promise<{ ok: true }> {
  const me = await requireActor();
  await loadEditableAssignment(assignmentId, me.employeeId);
  const sql = getSql();
  const [q] = await sql<{ question_type: string }[]>`SELECT question_type FROM review_questions WHERE id = ${questionId} AND active`;
  if (!q || q.question_type !== "text") throw new Error("ไม่พบคำถามนี้");
  const trimmed = (text ?? "").trim();
  await sql`
    INSERT INTO review_answers (assignment_id, question_id, rating, comment, text_answer)
    VALUES (${assignmentId}, ${questionId}, NULL, NULL, ${trimmed || null})
    ON CONFLICT (assignment_id, question_id) DO UPDATE
      SET rating = NULL, comment = NULL, text_answer = EXCLUDED.text_answer`;
  return { ok: true };
}

/** Mark a form submitted — every scale question that applies must be rated or marked "ไม่ได้เห็น" (text questions are optional). */
export async function submitAssignment(assignmentId: string): Promise<{ ok: true }> {
  const me = await requireActor();
  const a = await loadEditableAssignment(assignmentId, me.employeeId);
  const profile = await subjectProfile(a.subject_id);
  const formKey = formKeyFor(a.review_type, profile.manages);
  const qs = (await formQuestions(formKey, profile)).filter((q) => q.question_type === "scale");
  const sql = getSql();
  const answered = await sql<{ question_id: string }[]>`
    SELECT question_id::text FROM review_answers
    WHERE assignment_id = ${assignmentId} AND (rating IS NOT NULL OR not_seen)`;
  const done = new Set(answered.map((r) => r.question_id));
  const missing = qs.filter((q) => !done.has(q.id)).length;
  if (missing > 0) throw new Error(`กรุณาตอบครบทุกข้อก่อน submit (ยังขาด ${missing} ข้อ)`);
  await sql`UPDATE review_assignments SET submitted_at = now(), updated_at = now() WHERE id = ${assignmentId} AND submitted_at IS NULL`;
  revalidateAll();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Calibration (leadership) + AI backfill (admin)
// ---------------------------------------------------------------------------

/** Leadership correction of one answer's rating; null clears it. Recomputes the cycle's summaries. */
export async function overrideAnswerRating(
  answerId: string,
  cycleId: string,
  rating: number | null,
  reason: string | null,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const me = await requireActor();
    if (!isLeadership(me)) return { ok: false, error: "เฉพาะ admin / ผู้บริหารเท่านั้น" };
    if (rating != null && (!Number.isInteger(rating) || rating < 1 || rating > 5)) return { ok: false, error: "คะแนนต้องเป็น 1–5" };
    const sql = getSql();
    const [row] = await sql<{ cycle_id: string; status: string }[]>`
      SELECT ra.cycle_id::text, c.status::text FROM review_answers a
      JOIN review_assignments ra ON ra.id = a.assignment_id JOIN review_cycles c ON c.id = ra.cycle_id
      WHERE a.id = ${answerId}`;
    if (!row || row.cycle_id !== cycleId) return { ok: false, error: "ไม่พบคำตอบนี้" };
    if (row.status !== "closed") return { ok: false, error: "ปรับคะแนนได้หลังปิดรอบแล้วเท่านั้น" };
    await sql`SELECT public.override_answer_rating(${answerId}::uuid, ${rating}::int, ${reason}, ${me.employeeId})`;
    revalidateAll();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "บันทึกไม่สำเร็จ" };
  }
}

/** Admin: run the AI check over a cycle's answers that have a comment but no analysis yet, one batch per call. */
export async function backfillCycleAiAnalysis(
  cycleId: string,
  limit = 8,
): Promise<{ ok: boolean; processed: number; remaining: number; error?: string }> {
  try {
    await requireAdmin();
    if (!aiReviewConfigured()) return { ok: false, processed: 0, remaining: 0, error: "ยังไม่ได้ตั้งค่า AI (ANTHROPIC_API_KEY)" };
    const sql = getSql();
    const pending = await sql<{ id: string; rating: number; comment: string; prompt_th: string; subject_id: number }[]>`
      SELECT a.id::text, a.rating, a.comment, q.prompt_th, ra.subject_id::int
      FROM review_answers a
      JOIN review_assignments ra ON ra.id = a.assignment_id
      JOIN review_questions q ON q.id = a.question_id
      WHERE ra.cycle_id = ${cycleId} AND ra.submitted_at IS NOT NULL
        AND a.rating IS NOT NULL AND btrim(coalesce(a.comment, '')) <> '' AND a.ai_analysis IS NULL
      ORDER BY a.created_at`;
    const batch = pending.slice(0, Math.max(1, limit));
    const people = await peopleByIds(batch.map((b) => b.subject_id));
    const jdCache = new Map<string, string | null>();
    let processed = 0;
    for (const a of batch) {
      const title = people.get(a.subject_id)?.job_title ?? null;
      const key = (title ?? "").toLowerCase();
      if (!jdCache.has(key)) jdCache.set(key, await jdFor(title));
      const ai = await analyzeReviewComment({
        competencyName: a.prompt_th,
        jd: jdCache.get(key) ?? null,
        rating: a.rating as Rating,
        comment: a.comment.trim(),
        subjectRole: title,
      });
      await sql`UPDATE review_answers SET ai_analysis = ${sql.json(ai)} WHERE id = ${a.id}`;
      processed++;
    }
    revalidateAll();
    return { ok: true, processed, remaining: pending.length - processed };
  } catch (e) {
    return { ok: false, processed: 0, remaining: 0, error: e instanceof Error ? e.message : "วิเคราะห์ไม่สำเร็จ" };
  }
}

// ---------------------------------------------------------------------------
// Collaboration data (admin) — feeds peer auto-match
// ---------------------------------------------------------------------------

export type CollaborationItem = { person_email: string; collaborator_email: string; score: number };

export async function bulkUpsertCollaborationPairs(items: CollaborationItem[]): Promise<{ ok: true; upserted: number; skipped: number }> {
  const { employeeId } = await requireAdmin();
  const sql = getSql();
  const emps = await sql<{ id: number; email: string }[]>`SELECT id::int, email FROM employees`;
  const idByEmail = new Map(emps.map((e) => [e.email.toLowerCase(), e.id]));
  let upserted = 0;
  let skipped = 0;
  for (const raw of items) {
    const personId = idByEmail.get((raw.person_email ?? "").trim().toLowerCase());
    const collabId = idByEmail.get((raw.collaborator_email ?? "").trim().toLowerCase());
    if (!personId || !collabId || personId === collabId) {
      skipped++;
      continue;
    }
    const score = Number.isFinite(raw.score) ? raw.score : 0;
    await sql`
      INSERT INTO collaboration_pairs (person_id, collaborator_id, score, created_by)
      VALUES (${personId}, ${collabId}, ${score}, ${employeeId})
      ON CONFLICT (person_id, collaborator_id) DO UPDATE SET score = EXCLUDED.score, updated_at = now()`;
    upserted++;
  }
  revalidatePath(ADMIN);
  return { ok: true, upserted, skipped };
}

export async function clearCollaborationPairs(): Promise<{ ok: true; deleted: number }> {
  await requireAdmin();
  const res = await getSql()`DELETE FROM collaboration_pairs`;
  revalidatePath(ADMIN);
  return { ok: true, deleted: res.count };
}

// ---------------------------------------------------------------------------
// Job descriptions (admin) — context for the AI comment check
// ---------------------------------------------------------------------------

export type BulkJDItem = { job_title: string; description: string; responsibilities?: string; requirements?: string };

async function upsertJd(item: BulkJDItem, by: number | null) {
  await getSql()`
    INSERT INTO job_descriptions (job_title, description, responsibilities, requirements, created_by)
    VALUES (${item.job_title}, ${item.description}, ${item.responsibilities ?? ""}, ${item.requirements ?? ""}, ${by})
    ON CONFLICT ((lower(job_title))) DO UPDATE
      SET job_title = EXCLUDED.job_title, description = EXCLUDED.description,
          responsibilities = EXCLUDED.responsibilities, requirements = EXCLUDED.requirements,
          active = true, updated_at = now()`;
}

export async function upsertJobDescription(fd: FormData) {
  const { employeeId } = await requireAdmin();
  const id = str(fd, "id");
  const item = {
    job_title: str(fd, "job_title"),
    description: str(fd, "description"),
    responsibilities: str(fd, "responsibilities"),
    requirements: str(fd, "requirements"),
  };
  if (!item.job_title) throw new Error("กรุณาใส่ชื่อตำแหน่ง");
  if (!item.description) throw new Error("กรุณาใส่คำอธิบายงาน");
  if (id) {
    await getSql()`
      UPDATE job_descriptions SET job_title = ${item.job_title}, description = ${item.description},
        responsibilities = ${item.responsibilities}, requirements = ${item.requirements}, updated_at = now()
      WHERE id = ${id}`;
  } else {
    await upsertJd(item, employeeId);
  }
  revalidatePath(`${ADMIN}/jd`);
}

export async function deleteJobDescription(fd: FormData) {
  await requireAdmin();
  await getSql()`DELETE FROM job_descriptions WHERE id = ${str(fd, "id")}`;
  revalidatePath(`${ADMIN}/jd`);
}

export async function bulkUpsertJobDescriptions(items: BulkJDItem[]): Promise<{ ok: true; upserted: number; skipped: number }> {
  const { employeeId } = await requireAdmin();
  let upserted = 0;
  let skipped = 0;
  for (const raw of items) {
    const item = {
      job_title: (raw.job_title ?? "").trim(),
      description: (raw.description ?? "").trim(),
      responsibilities: (raw.responsibilities ?? "").trim(),
      requirements: (raw.requirements ?? "").trim(),
    };
    if (!item.job_title || !item.description) {
      skipped++;
      continue;
    }
    await upsertJd(item, employeeId);
    upserted++;
  }
  revalidatePath(`${ADMIN}/jd`);
  return { ok: true, upserted, skipped };
}
