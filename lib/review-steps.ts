import { getSql } from "./pg";
import { hrConfigured, hrSql } from "./hr";
import { mailStatus, sendMails, type Mail } from "./mailer";
import { syncHireDatesFromHr } from "./hire-date-sync";
import { peerSets, runPeerBot } from "./peer-bot";
import { CURATE_TARGET, REVIEW_TYPE_LABEL_TH, type ReviewType } from "./review-constants";
import { eligiblePeople } from "./review-360";
import { finalScores } from "./review-results";

/**
 * Performance 360 runs on the dates HR sets per cycle. Nothing runs by itself: on the day, HR presses
 * "ส่ง" on the step, which does its system action and e-mails everyone concerned (link + what to do +
 * deadline). Steps run in order, once.
 *
 *   announce  (announce_on) everyone: are you in this round? check your details
 *   curate    (curate_on)   open the round, system picks peers → supervisors confirm
 *   review    (review_on)   review forms created → every reviewer
 *   close     (review_due+1) round closed, scores computed → HR + C-level calibrate
 *   result    (result_on)   needs calibration confirmed → results released, HR system updated, everyone told
 */

export type StepKey = "announce" | "curate" | "review" | "close" | "result";

export const STEPS: { key: StepKey; label: string; who: string; date: (c: ScheduleCycle) => string | null }[] = [
  { key: "announce", label: "ประกาศรอบ · เช็คสิทธิ์", who: "พนักงานทุกคน", date: (c) => c.announce_on },
  { key: "curate", label: "หัวหน้าคอนเฟิร์มคน", who: "หัวหน้าทีม", date: (c) => c.curate_on },
  { key: "review", label: "เริ่มประเมิน", who: "ทุกคนที่ต้องประเมิน", date: (c) => c.review_on },
  { key: "close", label: "ปิดรับ · Calibration", who: "HR + C-Level", date: (c) => addDays(c.review_due, 1) },
  { key: "result", label: "ประกาศผล · อัปเดต HR", who: "ทุกคนที่ได้รับการประเมิน", date: (c) => c.result_on },
];

export type ScheduleCycle = {
  id: string;
  name: string;
  status: "draft" | "active" | "closed";
  phase: "peer_pick" | "peer_curate" | "in_review" | null;
  is_test: boolean;
  start_date: string;
  end_date: string;
  probation_cutoff_date: string | null;
  announce_on: string | null;
  curate_on: string | null;
  review_on: string | null;
  review_due: string | null;
  result_on: string | null;
  calibrated_at: string | null;
  calibrated_by: string | null;
  results_released_at: string | null;
  hr_synced_at: string | null;
};

export type StepState = {
  key: StepKey;
  label: string;
  who: string;
  date: string | null;
  done: boolean;
  doneAt: string | null;
  emailed: number;
  failed: number;
  note: string | null;
  error: string | null;
};

const COLS = `id::text, name, status::text, phase::text, is_test, start_date::text, end_date::text, probation_cutoff_date::text,
  announce_on::text, curate_on::text, review_on::text, review_due::text, result_on::text,
  calibrated_at::text, calibrated_by, results_released_at::text, hr_synced_at::text`;

export async function getScheduleCycle(id: string): Promise<ScheduleCycle | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [c] = await getSql().unsafe<ScheduleCycle[]>(`SELECT ${COLS} FROM review_cycles WHERE id = $1`, [id]);
  return c ?? null;
}

export function addDays(d: string | null, n: number): string | null {
  if (!d) return null;
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

export function todayBkk(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
}

export function thaiDate(d: string | null): string {
  if (!d) return "—";
  return new Date(`${d}T00:00:00+07:00`).toLocaleDateString("th-TH", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Bangkok" });
}

/**
 * Rounds without dates (made before the dated steps existed) count a step as done once the round moved
 * past it. Dated rounds only count a step done when it finished, e-mails included — so a step whose
 * action ran but whose e-mails failed stays open and can be pressed again.
 */
function impliedDone(c: ScheduleCycle, key: StepKey): boolean {
  if (c.announce_on) return false;
  switch (key) {
    case "announce":
    case "curate":
      return c.status !== "draft";
    case "review":
      return c.status === "closed" || c.phase === "in_review";
    case "close":
      return c.status === "closed";
    case "result":
      return !!c.results_released_at;
  }
}

export async function stepStates(c: ScheduleCycle): Promise<StepState[]> {
  const rows = await getSql()<{ step: StepKey; done_at: string | null; emailed: number; failed: number; note: string | null; last_error: string | null }[]>`
    SELECT step, done_at::text, emailed, failed, note, last_error FROM review_cycle_steps WHERE cycle_id = ${c.id}`;
  const by = new Map(rows.map((r) => [r.step, r]));
  return STEPS.map((s) => {
    const r = by.get(s.key);
    const done = !!r?.done_at || impliedDone(c, s.key);
    return {
      key: s.key,
      label: s.label,
      who: s.who,
      date: s.date(c),
      done,
      doneAt: r?.done_at ?? null,
      emailed: r?.emailed ?? 0,
      failed: r?.failed ?? 0,
      note: r?.note ?? null,
      error: done ? null : (r?.last_error ?? null),
    };
  });
}

/** Dates must be in order: announce < curate < review ≤ due < result. */
export function scheduleProblem(d: Pick<ScheduleCycle, "announce_on" | "curate_on" | "review_on" | "review_due" | "result_on">): string | null {
  const list: [string, string | null][] = [
    ["วันประกาศรอบ", d.announce_on],
    ["วันหัวหน้าคอนเฟิร์มคน", d.curate_on],
    ["วันเริ่มประเมิน", d.review_on],
    ["วันสุดท้ายของการประเมิน", d.review_due],
    ["วันประกาศผล", d.result_on],
  ];
  const missing = list.filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) return `กรุณาใส่${missing.join(", ")}`;
  for (let i = 1; i < list.length; i++) {
    const [pk, pv] = list[i - 1];
    const [k, v] = list[i];
    const ok = i === 3 ? v! >= pv! : v! > pv!;
    if (!ok) return `${k} ต้อง${i === 3 ? "ไม่ก่อน" : "หลัง"}${pk}`;
  }
  const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  if (days(d.announce_on!, d.curate_on!) < 3) return "ให้เวลาทุกคนเช็คข้อมูลหลังประกาศรอบอย่างน้อย 3 วัน (วันหัวหน้าคอนเฟิร์มคน ≥ วันประกาศ + 3)";
  if (days(d.curate_on!, d.review_on!) < 3) return "ให้หัวหน้ามีเวลาคอนเฟิร์มคนอย่างน้อย 3 วัน (วันเริ่มประเมิน ≥ วันหัวหน้าคอนเฟิร์มคน + 3)";
  if (days(d.review_on!, d.review_due!) < 7) return "ช่วงประเมินควรมีอย่างน้อย 7 วัน";
  return null;
}

// ---------------------------------------------------------------------------
// Cycle actions (shared by the admin buttons and the dated steps)
// ---------------------------------------------------------------------------

/** draft → active (peer_curate). The system picks 3 peers per person from ClickUp; supervisors confirm. */
export async function activateCycle(id: string) {
  const sql = getSql();
  const [c] = await sql<{ status: string; probation_cutoff_date: string | null }[]>`
    SELECT status::text, probation_cutoff_date::text FROM review_cycles WHERE id = ${id}`;
  if (!c) throw new Error("ไม่พบรอบนี้");
  if (c.status !== "draft") throw new Error("เปิดได้เฉพาะรอบที่เป็น draft");
  if (!c.probation_cutoff_date) throw new Error("ตั้งวันตัดผ่านทดลองงานก่อนเปิดรอบ");
  await syncHireDatesFromHr();
  const [other] = await sql<{ name: string }[]>`
    SELECT name FROM review_cycles WHERE status = 'active' AND NOT is_test AND id <> ${id} LIMIT 1`;
  if (other) throw new Error(`มีรอบ "${other.name}" เปิดอยู่แล้ว — ปิดรอบนั้นก่อน`);
  await sql`
    UPDATE review_cycles SET status = 'active', phase = 'peer_curate', activated_at = now(),
      peer_pick_started_at = now(), peer_curate_started_at = now(), updated_at = now()
    WHERE id = ${id} AND status = 'draft'`;
  try {
    await runPeerBot(id);
  } catch (e) {
    console.error("[reviews] peer bot failed:", e instanceof Error ? e.message : e);
  }
}

/** peer_curate → in_review: creates every review form. Refused while someone has fewer than 3 peers. */
export async function enterReview(id: string) {
  await syncHireDatesFromHr();
  const people = await eligiblePeople(id);
  const { effective } = await peerSets(id);
  const short = people.filter((p) => (effective.get(p.id)?.length ?? 0) < Math.min(CURATE_TARGET, people.length - 1));
  if (short.length)
    throw new Error(`ยังมี ${short.length} คนที่ peer ไม่ครบ ${CURATE_TARGET} คน (${short.slice(0, 5).map((p) => p.name).join(", ")}${short.length > 5 ? " …" : ""}) — ให้หัวหน้าเลือกเพิ่มก่อน`);
  await getSql().begin(async (tx) => {
    await tx`UPDATE review_cycles SET phase = 'in_review', in_review_started_at = now(), updated_at = now() WHERE id = ${id}`;
    await tx`SELECT public.generate_assignments_for_cycle(${id}::uuid)`;
  });
}

/** in_review → closed; computes every person's score (calibration starts from these). */
export async function closeCycle(id: string) {
  const sql = getSql();
  const [c] = await sql<{ status: string; phase: string | null }[]>`SELECT status::text, phase::text FROM review_cycles WHERE id = ${id}`;
  if (!c || c.status !== "active" || c.phase !== "in_review") throw new Error("ปิดได้เฉพาะรอบที่อยู่ในขั้นกำลังประเมิน");
  await sql`UPDATE review_cycles SET status = 'closed', phase = NULL, closed_at = now(), updated_at = now() WHERE id = ${id} AND status = 'active'`;
  try {
    await sql`SELECT public.compute_cycle_summaries(${id}::uuid)`;
  } catch (e) {
    console.error("[reviews] compute_cycle_summaries failed:", e instanceof Error ? e.message : e);
  }
}

/** Writes final (calibrated) scores into the HR system (hr.foretoday.asia) via corep.publish_360_results. */
export async function syncResultsToHr(c: ScheduleCycle): Promise<number> {
  if (!hrConfigured()) throw new Error("ยังไม่ได้ตั้งค่าการเชื่อมฐานข้อมูล HR");
  const scores = await finalScores(c.id);
  const people = await getSql()<{ id: number; email: string }[]>`
    SELECT id::int, email FROM employees WHERE id = ANY(${scores.map((s) => s.subject_id)}::bigint[])`;
  const emailOf = new Map(people.map((p) => [p.id, p.email]));
  const upwardN = new Map(
    (await getSql()<{ id: number; n: number }[]>`
      SELECT subject_id::int AS id, count(*)::int AS n FROM review_assignments
      WHERE cycle_id = ${c.id} AND review_type = 'upward' AND submitted_at IS NOT NULL GROUP BY 1`).map((r) => [r.id, r.n]),
  );
  const rows = scores
    .filter((s) => s.final != null && emailOf.get(s.subject_id))
    .map((s) => {
      // Upward only with 3+ direct reports answering (anonymity), as in the result page.
      const { upward, ...rest } = s.per_review_type;
      const perType = (upwardN.get(s.subject_id) ?? 0) >= 3 && upward != null ? { ...rest, upward } : rest;
      return { email: emailOf.get(s.subject_id), overall: Math.round(s.final! * 100) / 100, per_review_type: perType };
    });
  const cycle = { id: c.id, name: c.name, start_date: c.start_date, end_date: c.end_date, probation_cutoff_date: c.probation_cutoff_date };
  let n: number;
  try {
    // corep_reader sessions default to read-only; the function is its only write path (SECURITY DEFINER).
    n = await hrSql().begin(async (tx) => {
      await tx`SET TRANSACTION READ WRITE`;
      const [r] = await tx<{ n: number }[]>`SELECT corep.publish_360_results(${tx.json(cycle)}, ${tx.json(rows)}) AS n`;
      return Number(r?.n ?? 0);
    });
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    if (/publish_360_results/.test(m) && /does not exist|permission/.test(m))
      throw new Error("ระบบ HR ยังไม่ได้ติดตั้งฟังก์ชันรับผล — รัน corep-hr-reader/publish_360.sql ใน Supabase ของ HR ก่อน");
    throw new Error(`อัปเดตระบบ HR ไม่สำเร็จ: ${m}`);
  }
  await getSql()`UPDATE review_cycles SET hr_synced_at = now() WHERE id = ${c.id}`;
  return n;
}

// ---------------------------------------------------------------------------
// E-mails
// ---------------------------------------------------------------------------

export const APP = () => (process.env.APP_URL ?? "https://360.foretoday.asia").replace(/\/$/, "");
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function mailHtml(p: { name: string; intro: string; todo: string[]; link: string; button: string; deadline?: string | null; extra?: string }): string {
  const li = p.todo.map((t) => `<li style="margin:0 0 6px">${t}</li>`).join("");
  return `<!doctype html><html><body style="margin:0;background:#f5f5f4;font-family:'Sarabun','Noto Sans Thai',Arial,sans-serif;color:#1c1917">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px;border:1px solid #e7e5e4">
<tr><td style="padding:16px 24px;border-bottom:3px solid #f47230"><img src="${APP()}/brand/logo-nav.png" alt="ForeToday" width="120" style="display:block;height:auto;border:0;margin:0 0 6px"><span style="font-size:12px;font-weight:700;letter-spacing:.12em;color:#f47230">PERFORMANCE 360</span></td></tr>
<tr><td style="padding:24px;font-size:15px;line-height:1.65">
<p style="margin:0 0 12px">สวัสดีค่ะ คุณ${esc(p.name)}</p>
<p style="margin:0 0 16px">${p.intro}</p>
${p.extra ?? ""}
<p style="margin:0 0 6px;font-weight:700">สิ่งที่ต้องทำ</p>
<ol style="margin:0 0 18px;padding-left:20px">${li}</ol>
${p.deadline ? `<p style="margin:0 0 18px;padding:10px 12px;background:#fff7ed;border-radius:8px;color:#9a3412"><strong>ภายใน ${esc(p.deadline)}</strong></p>` : ""}
<p style="margin:0 0 8px"><a href="${p.link}" style="display:inline-block;background:#f47230;color:#fff;text-decoration:none;font-weight:700;padding:11px 20px;border-radius:10px">${esc(p.button)}</a></p>
<p style="margin:0;font-size:12px;color:#78716c">หรือเปิดลิงก์: <a href="${p.link}" style="color:#257de0">${p.link}</a></p>
</td></tr>
<tr><td style="padding:14px 24px;border-top:1px solid #e7e5e4;font-size:12px;color:#78716c">ส่งจากระบบ Performance 360 โดยทีม HR · มีคำถามติดต่อทีม HR</td></tr>
</table></td></tr></table></body></html>`;
}

type Person = { id: number; name: string; email: string };
const ul = (items: string[]) => `<ul style="margin:0 0 16px;padding-left:20px">${items.map((i) => `<li>${i}</li>`).join("")}</ul>`;

/** The e-mails a step sends, built from the current data (also used for the admin preview). */
export async function stepMails(c: ScheduleCycle, key: StepKey): Promise<Mail[]> {
  const sql = getSql();
  const app = APP();
  const round = `<strong>${esc(c.name)}</strong>`;

  if (key === "announce") {
    const people = await sql<(Person & { ok: boolean; c_level: boolean; reports: number })[]>`
      SELECT e.id::int, e.name, e.email, public.is_employee_eligible_for_cycle(e.id, ${c.id}::uuid) AS ok, e.is_c_level AS c_level,
             (SELECT count(*)::int FROM employees r WHERE r.review_manager_id = e.id AND r.id <> e.id AND r.active = 1
                AND public.is_employee_eligible_for_cycle(r.id, ${c.id}::uuid)) AS reports
      FROM employees e WHERE e.active = 1 AND e.email LIKE '%@%'
        AND NOT public.is_leaving_for_cycle(e.id, ${c.id}::uuid) -- leavers get their own early e-mail
      ORDER BY e.name`;
    const fixBy = thaiDate(addDays(c.curate_on, -1));
    return people.map((p) =>
      p.c_level
        ? {
            to: p.email,
            subject: `[Performance 360] ประกาศรอบ ${c.name} — บทบาทของคุณ: ผู้ประเมิน + Calibration`,
            html: mailHtml({
              name: p.name,
              intro: `HR ประกาศรอบประเมิน ${round} แล้ว · ในฐานะ C-Level <strong>คุณไม่ถูกประเมินในรอบนี้</strong> แต่เป็นผู้ประเมินลูกทีม${p.reports ? ` (${p.reports} คน)` : ""} และร่วม Calibration กับ HR`,
              todo: [
                `${thaiDate(c.curate_on)}: คอนเฟิร์มเพื่อนร่วมงานที่จะประเมินลูกทีมของคุณ`,
                `${thaiDate(c.review_on)} – ${thaiDate(c.review_due)}: ประเมินลูกทีมในฐานะหัวหน้า`,
                `ก่อน ${thaiDate(c.result_on)}: Calibration ร่วมกับ HR`,
              ],
              link: `${app}/performance-360`,
              button: "เปิด Performance 360",
            }),
          }
        : p.ok
        ? {
            to: p.email,
            subject: `[Performance 360] ประกาศรอบ ${c.name} — คุณมีสิทธิ์เข้าร่วม`,
            html: mailHtml({
              name: p.name,
              intro: `HR ประกาศรอบประเมิน ${round} แล้ว และ<strong>คุณมีสิทธิ์เข้าร่วมรอบนี้</strong> · ช่วงประเมินคือ ${thaiDate(c.review_on)} – ${thaiDate(c.review_due)}`,
              todo: [
                "เปิดลิงก์ด้านล่าง เช็คว่าชื่อ ตำแหน่ง ทีม และหัวหน้าของคุณถูกต้อง",
                "ถ้ามีข้อมูลไม่ถูกต้อง แจ้งทีม HR",
                `ช่วงประเมิน ${thaiDate(c.review_on)} – ${thaiDate(c.review_due)} ระบบจะส่งอีเมลพร้อมลิงก์แบบประเมินให้อีกครั้ง`,
              ],
              deadline: fixBy,
              link: `${app}/performance-360`,
              button: "เช็คสิทธิ์และข้อมูลของฉัน",
            }),
          }
        : {
            to: p.email,
            subject: `[Performance 360] ประกาศรอบ ${c.name} — รอบนี้คุณยังไม่เข้าเกณฑ์`,
            html: mailHtml({
              name: p.name,
              intro: `HR ประกาศรอบประเมิน ${round} แล้ว รอบนี้รับเฉพาะคนที่ผ่านทดลองงานภายใน ${thaiDate(c.probation_cutoff_date)} — <strong>คุณยังไม่เข้าเกณฑ์รอบนี้</strong> และจะได้เข้าร่วมรอบถัดไป`,
              todo: ["เปิดลิงก์ด้านล่างเพื่อดูรายละเอียด", "ถ้าคิดว่าข้อมูลไม่ถูกต้อง (เช่น วันเริ่มงาน) แจ้งทีม HR"],
              deadline: fixBy,
              link: `${app}/performance-360`,
              button: "ดูรายละเอียด",
            }),
          },
    );
  }

  if (key === "curate") {
    const rows = await sql<(Person & { report: string })[]>`
      SELECT s.id::int, s.name, s.email, e.name AS report
      FROM employees e JOIN employees s ON s.id = e.review_manager_id
      WHERE e.active = 1 AND s.active = 1 AND s.id <> e.id AND s.email LIKE '%@%'
        AND public.is_employee_eligible_for_cycle(e.id, ${c.id}::uuid)
      ORDER BY s.name, e.name`;
    const by = new Map<number, { p: Person; reports: string[] }>();
    for (const r of rows) {
      const g = by.get(r.id) ?? { p: r, reports: [] };
      g.reports.push(r.report);
      by.set(r.id, g);
    }
    return [...by.values()].map(({ p, reports }) => ({
      to: p.email,
      subject: `[Performance 360] ${c.name} — คอนเฟิร์มเพื่อนร่วมงานที่จะประเมินลูกทีม (${reports.length} คน)`,
      html: mailHtml({
        name: p.name,
        intro: `ระบบเลือกเพื่อนร่วมงานจาก ClickUp ให้ลูกทีมของคุณแล้ว คนละ ${CURATE_TARGET} คน — คนที่ทำงานด้วยกันจริงจะเป็นคนประเมิน`,
        extra: `<p style="margin:0 0 6px;font-weight:700">ลูกทีมของคุณในรอบนี้</p>${ul(reports.map(esc))}`,
        todo: [
          "เปิดลิงก์ด้านล่าง ดูรายชื่อเพื่อนร่วมงานที่ระบบเลือกให้ลูกทีมแต่ละคน",
          "ถ้ามีคนที่ไม่ได้ทำงานด้วยกันจริง กด “เปลี่ยนคน” แล้วเลือกคนที่เหมาะกว่า",
          `กดยืนยันให้ครบทุกคน (คนละ ${CURATE_TARGET} คน)`,
        ],
        deadline: thaiDate(addDays(c.review_on, -1)),
        link: `${app}/performance-360/curate`,
        button: "คอนเฟิร์มเพื่อนร่วมงาน",
      }),
    }));
  }

  if (key === "review") {
    const rows = await sql<(Person & { review_type: ReviewType; subject: string })[]>`
      SELECT r.id::int, r.name, r.email, a.review_type::text, s.name AS subject
      FROM review_assignments a JOIN employees r ON r.id = a.reviewer_id JOIN employees s ON s.id = a.subject_id
      WHERE a.cycle_id = ${c.id} AND a.submitted_at IS NULL AND r.email LIKE '%@%'
      ORDER BY r.name, a.review_type, s.name`;
    const by = new Map<number, { p: Person; items: string[] }>();
    for (const r of rows) {
      const g = by.get(r.id) ?? { p: r, items: [] };
      g.items.push(r.review_type === "self" ? "ประเมินตัวเอง" : `${REVIEW_TYPE_LABEL_TH[r.review_type]}: ${esc(r.subject)}`);
      by.set(r.id, g);
    }
    return [...by.values()].map(({ p, items }) => ({
      to: p.email,
      subject: `[Performance 360] ${c.name} — แบบประเมินของคุณพร้อมแล้ว (${items.length} ฉบับ)`,
      html: mailHtml({
        name: p.name,
        intro: `เริ่มช่วงประเมินรอบ ${round} แล้ว คุณมีแบบประเมิน ${items.length} ฉบับ`,
        extra: ul(items),
        todo: [
          "อ่านคำอธิบายสเกลก่อนเริ่ม — <strong>3 = ทำได้ตามมาตรฐานของระดับตำแหน่ง (ดี)</strong> ไม่ใช่กลาง ๆ",
          "ข้อที่ให้ 1, 4 หรือ 5 ใส่ตัวอย่างงานจริงสั้น ๆ · ถ้าไม่เคยเห็นเรื่องนั้น เลือก “ไม่ได้เห็น”",
          "ส่งให้ครบทุกฉบับ คำตอบเป็นความลับ เจ้าตัวจะไม่เห็นชื่อผู้ประเมิน",
        ],
        deadline: thaiDate(c.review_due),
        link: `${app}/performance-360`,
        button: "เริ่มประเมิน",
      }),
    }));
  }

  if (key === "close") {
    const [[n], people] = await Promise.all([
      sql<{ done: number; total: number }[]>`
        SELECT count(*) FILTER (WHERE submitted_at IS NOT NULL)::int AS done, count(*)::int AS total
        FROM review_assignments WHERE cycle_id = ${c.id}`,
      sql<Person[]>`
        SELECT e.id::int, e.name, e.email FROM employees e
        WHERE e.active = 1 AND e.email LIKE '%@%'
          AND (e.is_c_level OR e.is_hr OR EXISTS (SELECT 1 FROM users u WHERE lower(u.email) = lower(e.email) AND u.role = 'admin'))
        ORDER BY e.name`,
    ]);
    return people.map((p) => ({
      to: p.email,
      subject: `[Performance 360] ${c.name} — ปิดรับแบบประเมินแล้ว ถึงขั้น Calibration`,
      html: mailHtml({
        name: p.name,
        intro: `ปิดรับแบบประเมินรอบ ${round} แล้ว (ส่งแล้ว ${n?.done ?? 0} จาก ${n?.total ?? 0} ฉบับ) ระบบคำนวณคะแนนเบื้องต้นให้แล้ว`,
        todo: [
          "ดูภาพรวมคะแนนของทั้งบริษัทและรายคน",
          "ประชุม Calibration (HR + C-Level) ปรับคะแนนสุดท้ายรายคนพร้อมเหตุผล",
          "HR กด “ยืนยันผล Calibration” — จากนั้น HR กดประกาศผล — ผลจะอัปเดตเข้า HR.foretoday.asia",
        ],
        deadline: thaiDate(addDays(c.result_on, -1)),
        link: `${app}/performance-360/calibration/${c.id}`,
        button: "เปิดหน้า Calibration",
      }),
    }));
  }

  // result
  const scores = await finalScores(c.id);
  const people = await sql<Person[]>`
    SELECT id::int, name, email FROM employees WHERE id = ANY(${scores.map((s) => s.subject_id)}::bigint[]) AND active = 1 AND email LIKE '%@%' ORDER BY name`;
  return people.map((p) => ({
    to: p.email,
    subject: `[Performance 360] ผลประเมินรอบ ${c.name} ของคุณพร้อมแล้ว`,
    html: mailHtml({
      name: p.name,
      intro: `ผลประเมินรอบ ${round} ผ่านการ Calibration โดย HR และผู้บริหารแล้ว ผลของคุณบันทึกใน <a href="https://hr.foretoday.asia" style="color:#257de0">HR.foretoday.asia</a> เรียบร้อย`,
      todo: [
        "เปิดดูผลของคุณ: คะแนนรวม กราฟ 5 ด้าน สิ่งที่ทำได้ดี และแนวทางการพัฒนา",
        "จดเรื่องที่อยากพัฒนาต่อ 1–2 เรื่อง",
        "นัดคุยกับหัวหน้าใน 1on1 ถัดไป",
      ],
      link: `${app}/performance-360/result/${c.id}`,
      button: "ดูผลประเมินของฉัน",
    }),
  }));
}

// ---------------------------------------------------------------------------
// Running steps
// ---------------------------------------------------------------------------

async function recordError(cycleId: string, key: StepKey, error: string) {
  await getSql()`
    INSERT INTO review_cycle_steps (cycle_id, step, last_error, tried_at) VALUES (${cycleId}, ${key}, ${error}, now())
    ON CONFLICT (cycle_id, step) DO UPDATE SET last_error = EXCLUDED.last_error, tried_at = now()`;
}

/** Runs one step: checks order + preconditions, does the system action, sends the e-mails, records it. */
export async function runStep(cycleId: string, key: StepKey, by: string): Promise<StepState> {
  let c = await getScheduleCycle(cycleId);
  if (!c) throw new Error("ไม่พบรอบนี้");
  const states = await stepStates(c);
  const idx = STEPS.findIndex((s) => s.key === key);
  const me = states[idx];
  if (me.done) throw new Error(`ขั้น “${me.label}” ทำไปแล้ว`);
  const before = states.slice(0, idx).find((s) => !s.done);
  if (before) throw new Error(`ต้องทำขั้น “${before.label}” ก่อน`);
  try {
    if (!(await mailStatus()).connected) throw new Error("ยังไม่ได้เชื่อมอีเมลผู้ส่ง — กด “เชื่อมอีเมลผู้ส่ง” ในหน้าจัดการรอบ");
    let note: string | null = null;
    await syncHireDatesFromHr(); // every step: HR managers, C-Level, interns, leavers, hire dates, probation passes
    // Each action is skipped when a previous press already did it (the e-mails may be what failed).
    if (key === "curate" && c.status === "draft") await activateCycle(c.id);
    if (key === "review" && c.status === "active" && c.phase !== "in_review") await enterReview(c.id);
    if (key === "close" && c.status === "active") await closeCycle(c.id);
    if (key === "result") {
      if (!c.calibrated_at) throw new Error("ยังไม่ได้ยืนยันผล Calibration — HR + C-Level ต้องยืนยันก่อนประกาศผล");
      const n = await syncResultsToHr(c);
      note = `อัปเดตเข้า HR.foretoday.asia ${n} คน`;
      // Open the result pages before the e-mails go out (their link points there).
      await getSql()`UPDATE review_cycles SET results_released_at = coalesce(results_released_at, now()) WHERE id = ${c.id}`;
    }
    c = (await getScheduleCycle(cycleId))!;
    const sql = getSql();
    // Only company addresses get mail (personal Gmail etc. are skipped and listed in the note).
    const all = await stepMails(c, key);
    const skipped = all.filter((m) => !/@foretoday\.asia$/i.test(m.to)).map((m) => m.to);
    if (skipped.length) note = [note, `ข้าม (ไม่ใช่อีเมลบริษัท): ${skipped.join(", ")}`].filter(Boolean).join(" · ");
    const already = new Set(
      (await sql<{ email: string }[]>`SELECT email FROM review_step_mails WHERE cycle_id = ${cycleId} AND step = ${key}`).map((r) => r.email),
    );
    const { failed } = await sendMails(
      all.filter((m) => !already.has(m.to) && !skipped.includes(m.to)),
      async (to) => {
        await sql`INSERT INTO review_step_mails (cycle_id, step, email) VALUES (${cycleId}, ${key}, ${to}) ON CONFLICT DO NOTHING`;
      },
    );
    const [{ n: sent }] = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM review_step_mails WHERE cycle_id = ${cycleId} AND step = ${key}`;
    if (failed.length) throw new Error(`ส่งไม่ถึง ${failed.length} คน (${failed.map((f) => f.to).join(", ")}) — ส่งถึงแล้ว ${sent} คน · กดส่งอีกครั้งจะส่งเฉพาะคนที่ยังไม่ได้รับ`);
    await sql`
      INSERT INTO review_cycle_steps (cycle_id, step, done_at, done_by, emailed, failed, note, last_error, tried_at)
      VALUES (${cycleId}, ${key}, now(), ${by}, ${sent}, 0, ${note}, NULL, now())
      ON CONFLICT (cycle_id, step) DO UPDATE SET done_at = now(), done_by = EXCLUDED.done_by, emailed = EXCLUDED.emailed,
        failed = EXCLUDED.failed, note = EXCLUDED.note, last_error = NULL, tried_at = now()`;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await recordError(cycleId, key, msg);
    throw new Error(msg);
  }
  return (await stepStates((await getScheduleCycle(cycleId))!))[idx];
}
