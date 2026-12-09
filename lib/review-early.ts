import { getSql } from "./pg";
import { sendMails } from "./mailer";
import { PEER_REVIEW_MAX } from "./review-constants";
import { APP, esc, getScheduleCycle, mailHtml, thaiDate } from "./review-steps";

/**
 * People leaving before a round's results (ForeTeam resignation date) review others early — before their
 * last day — and are not reviewed themselves. Same strict rules as everyone: not passed probation, interns,
 * non-company e-mail → nothing. Forms: their HR line manager (upward), their reports (downward), and up to
 * PEER_REVIEW_MAX peers that HR picks (default: ClickUp, then same manager, then same team). All forms count in the round.
 */

export type EarlyPerson = { id: number; name: string; email: string; leaving_on: string; opened: boolean; emailed: boolean; due_on: string | null; done: number; total: number };
export type EarlyPlan = { upward: number[]; downward: number[]; peers: number[] };

/** Everyone leaving on/before the result date who passes the rules (and so may review). */
export async function leavers(cycleId: string): Promise<EarlyPerson[]> {
  return getSql()<EarlyPerson[]>`
    SELECT e.id::int, e.name, e.email, coalesce(r.due_on, e.leaving_on)::text AS leaving_on, (r.employee_id IS NOT NULL) AS opened, (r.emailed_at IS NOT NULL) AS emailed, r.due_on::text,
           (SELECT count(*)::int FROM review_assignments a WHERE a.cycle_id = ${cycleId} AND a.reviewer_id = e.id AND a.submitted_at IS NOT NULL) AS done,
           (SELECT count(*)::int FROM review_assignments a WHERE a.cycle_id = ${cycleId} AND a.reviewer_id = e.id) AS total
    FROM employees e LEFT JOIN review_early_reviewers r ON r.cycle_id = ${cycleId} AND r.employee_id = e.id
    WHERE (r.employee_id IS NOT NULL OR public.is_leaving_for_cycle(e.id, ${cycleId}::uuid))
      AND public.passes_review_rules(e.id, ${cycleId}::uuid)
    ORDER BY coalesce(r.due_on, e.leaving_on), e.name`;
}

/** Who this leaver reviews by default. Only people in the main round (eligible) can be reviewed. */
export async function earlyPlan(cycleId: string, employeeId: number): Promise<EarlyPlan> {
  const sql = getSql();
  const [me] = await sql<{ mgr: number | null; team: string | null }[]>`SELECT review_manager_id::int AS mgr, team_id AS team FROM employees WHERE id = ${employeeId}`;
  const ok = async (id: number) =>
    (await sql<{ ok: boolean }[]>`SELECT public.is_employee_eligible_for_cycle(${id}, ${cycleId}::uuid) AS ok`)[0]?.ok ?? false;
  const upward = me?.mgr && me.mgr !== employeeId && (await ok(me.mgr)) ? [me.mgr] : [];
  const downward = (
    await sql<{ id: number }[]>`
      SELECT id::int FROM employees WHERE review_manager_id = ${employeeId} AND id <> ${employeeId}
        AND public.is_employee_eligible_for_cycle(id, ${cycleId}::uuid) ORDER BY name`
  ).map((r) => r.id);
  const taken = new Set([employeeId, ...upward, ...downward]);
  // ClickUp collaboration first, then teammates under the same manager, then the same team.
  const mgr = me?.mgr ?? null;
  const team = me?.team ?? null;
  const peers = (
    await sql<{ id: number }[]>`
      SELECT e.id::int FROM employees e
      LEFT JOIN collaboration_pairs c ON c.person_id = ${employeeId} AND c.collaborator_id = e.id
      WHERE public.is_employee_eligible_for_cycle(e.id, ${cycleId}::uuid)
        AND (c.score > 0 OR e.review_manager_id = ${mgr}::bigint OR e.team_id = ${team})
      ORDER BY coalesce(c.score, 0) DESC, (e.review_manager_id = ${mgr}::bigint) DESC NULLS LAST, e.name`
  )
    .map((r) => r.id)
    .filter((id) => !taken.has(id))
    .slice(0, PEER_REVIEW_MAX);
  return { upward, downward, peers };
}

/** Opens the forms for one leaver and e-mails them the link. Peers are HR's pick (max PEER_REVIEW_MAX). */
export async function openEarly(cycleId: string, employeeId: number, peerIds: number[], by: number | null): Promise<{ forms: number; emailed: boolean }> {
  const sql = getSql();
  const c = await getScheduleCycle(cycleId);
  if (!c || c.status === "closed") throw new Error("รอบนี้ปิดแล้ว");
  const [p] = (await leavers(cycleId)).filter((l) => l.id === employeeId);
  if (!p) throw new Error("คนนี้ไม่เข้าเกณฑ์ประเมินก่อนออก (ยังไม่ผ่านโปร / intern / ไม่ใช่อีเมลบริษัท / ไม่ได้แจ้งออกก่อนประกาศผล)");
  const peers = [...new Set(peerIds.map(Number))].filter((n) => Number.isInteger(n) && n !== employeeId);
  if (peers.length > PEER_REVIEW_MAX) throw new Error(`เลือกเพื่อนร่วมงานได้ไม่เกิน ${PEER_REVIEW_MAX} คน`);
  const plan = await earlyPlan(cycleId, employeeId);
  const bad = (
    await sql<{ id: number }[]>`
      SELECT x::int AS id FROM unnest(${peers}::bigint[]) x WHERE NOT public.is_employee_eligible_for_cycle(x, ${cycleId}::uuid)`
  ).map((r) => r.id);
  if (bad.length) throw new Error("มีคนที่เลือกซึ่งไม่ได้อยู่ในรอบนี้ (ยังไม่ผ่านโปร / กำลังจะออก / C-Level)");
  const rows = [
    ...plan.upward.map((s) => ({ s, t: "upward" })),
    ...plan.downward.map((s) => ({ s, t: "downward" })),
    ...peers.filter((s) => !plan.upward.includes(s) && !plan.downward.includes(s)).map((s) => ({ s, t: "peer" })),
  ];
  if (!rows.length) throw new Error("ไม่มีใครให้คนนี้ประเมิน — เลือกเพื่อนร่วมงานอย่างน้อย 1 คน");

  await sql.begin(async (tx) => {
    await tx`
      INSERT INTO review_early_reviewers (cycle_id, employee_id, due_on, opened_by)
      VALUES (${cycleId}, ${employeeId}, ${p.leaving_on}::date, ${by})
      ON CONFLICT (cycle_id, employee_id) DO NOTHING`;
    // Unsent forms that are no longer in the plan go; sent ones always stay.
    await tx`
      DELETE FROM review_assignments a WHERE a.cycle_id = ${cycleId} AND a.reviewer_id = ${employeeId} AND a.submitted_at IS NULL
        AND NOT (a.subject_id = ANY(${rows.map((r) => r.s)}::bigint[]))`;
    for (const r of rows)
      await tx`
        INSERT INTO review_assignments (cycle_id, reviewer_id, subject_id, review_type)
        VALUES (${cycleId}, ${employeeId}, ${r.s}, ${r.t}::review_type) ON CONFLICT DO NOTHING`;
  });

  const [first] = await sql<{ emailed_at: string | null }[]>`
    SELECT emailed_at::text FROM review_early_reviewers WHERE cycle_id = ${cycleId} AND employee_id = ${employeeId}`;
  let emailed = false;
  if (!first?.emailed_at && /@foretoday\.asia$/i.test(p.email)) {
    const res = await sendMails([
      {
        to: p.email,
        subject: `[Performance 360] ประเมินเพื่อนร่วมงานก่อนวันทำงานสุดท้าย — ภายใน ${thaiDate(p.leaving_on)}`,
        html: mailHtml({
          name: p.name,
          intro: `ขอบคุณสำหรับทุกอย่างที่ผ่านมา · รอบประเมิน <strong>${esc(c.name)}</strong> จะเริ่มหลังวันทำงานสุดท้ายของคุณ HR จึงเปิดให้คุณประเมินก่อน (${rows.length} แบบ) — ความเห็นของคุณจะนับรวมในรอบนี้ ส่วนตัวคุณเองไม่ถูกประเมินในรอบนี้`,
          todo: ["เปิดลิงก์ด้านล่าง ประเมินทุกรายการให้ครบ แล้วกดส่ง", "ตอบตามที่เห็นจริง — คำตอบเป็นความลับ ผู้ถูกประเมินไม่เห็นชื่อคุณ"],
          deadline: thaiDate(p.leaving_on),
          link: `${APP()}/performance-360`,
          button: "เริ่มประเมิน",
        }),
      },
    ]);
    if (res.failed.length) throw new Error(`เปิดแบบประเมินแล้ว แต่ส่งอีเมลไม่สำเร็จ: ${res.failed[0].error}`);
    await sql`UPDATE review_early_reviewers SET emailed_at = now() WHERE cycle_id = ${cycleId} AND employee_id = ${employeeId}`;
    emailed = true;
  }
  return { forms: rows.length, emailed };
}

/** The round a leaver may fill early right now (opened, round not closed). */
export async function myEarlyCycle(employeeId: number): Promise<{ id: string; name: string; due_on: string } | null> {
  const [r] = await getSql()<{ id: string; name: string; due_on: string }[]>`
    SELECT c.id::text, c.name, r.due_on::text FROM review_early_reviewers r JOIN review_cycles c ON c.id = r.cycle_id
    WHERE r.employee_id = ${employeeId} AND c.status <> 'closed' AND NOT c.is_test
    ORDER BY r.opened_at DESC LIMIT 1`;
  return r ?? null;
}

/** Early forms are open while the round is not closed. */
export async function isEarlyOpen(cycleId: string, employeeId: number): Promise<boolean> {
  const [r] = await getSql()`
    SELECT 1 FROM review_early_reviewers r JOIN review_cycles c ON c.id = r.cycle_id
    WHERE r.cycle_id = ${cycleId} AND r.employee_id = ${employeeId} AND c.status <> 'closed'`;
  return !!r;
}
