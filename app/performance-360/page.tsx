import Link from "next/link";
import { ArrowUpRight, BarChart3, CalendarClock, CheckCircle2, ChevronRight, ClipboardCheck, Clock, History as HistoryIcon, Info, Settings2, Sparkles, UserPlus } from "lucide-react";
import { getSql } from "@/lib/pg";
import { DemoNotice } from "@/components/perf-ui";
import { PeerPicker, type PeerCandidate } from "@/components/reviews/peer-picker";
import { EnvelopeOnboarding } from "@/components/reviews/envelope-onboarding";
import { Avatar, EmptyCard, ReviewShell } from "@/components/reviews/shell";
import { REVIEW_TYPE_LABEL_TH, type ReviewType } from "@/lib/review-constants";
import { getScheduleCycle, thaiDate, addDays, type ScheduleCycle } from "@/lib/review-steps";
import { familyLabel, levelLabel } from "@/lib/job-profile";
import { myEarlyCycle } from "@/lib/review-early";
import { eligiblePeople, getActiveCycle, isEligible, peopleByIds, realAccess, requireViewer, roleLine, teamNameOf, type CycleRow } from "@/lib/review-360";

export const metadata = { title: "Performance 360 · ForeToday" };
export const dynamic = "force-dynamic";

const TITLE = "Performance 360";
const SUBTITLE = "ประเมิน 360° ทุกครึ่งปี — ตัวเอง · เพื่อนร่วมงาน · หัวหน้า · ลูกน้อง";

export default async function Performance360Page() {
  const viewer = await requireViewer();
  const me = viewer.employeeId;
  const access = await realAccess();
  const leadership = access.calibrator;
  const admin = viewer.role === "admin" && !viewer.demoOf;
  const cycle = await getActiveCycle();

  const [released] = await getSql()<{ id: string; name: string }[]>`
    SELECT c.id::text, c.name FROM review_cycles c
    WHERE c.results_released_at > now() - interval '60 days' AND NOT c.is_test
      AND EXISTS (SELECT 1 FROM review_summaries s WHERE s.cycle_id = c.id AND s.subject_id = ${me})
    ORDER BY c.results_released_at DESC LIMIT 1`;
  const top = (
    <>
      <DemoNotice demoOf={viewer.demoOf} email={viewer.email} />
      {released && (
        <Link href={`/performance-360/result/${released.id}`} className="flex items-center gap-3 rounded-2xl border border-green-200 bg-green-50 p-4 transition-colors hover:border-green-400">
          <BarChart3 size={20} className="shrink-0 text-green-700" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-green-900">ผลประเมินรอบ {released.name} ของคุณพร้อมแล้ว</span>
            <span className="block text-xs text-green-900/80">คะแนนรวม กราฟ 5 ด้าน และแนวทางการพัฒนา — ใช้คุยกับหัวหน้าใน 1on1</span>
          </span>
          <ChevronRight size={16} className="text-green-700" />
        </Link>
      )}
      {admin && <AdminLinks inReview={cycle?.phase === "in_review"} />}
    </>
  );
  const bottom = leadership ? <ResultsCard employeeId={me} /> : null;

  // Leaving before the results: HR opened the forms early — show only those, until the round closes.
  const early = await myEarlyCycle(me);
  if (early) {
    return (
      <ReviewShell title={TITLE} subtitle={SUBTITLE}>
        {top}
        <div className="rounded-2xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-900">
          <p className="font-bold">ประเมินก่อนวันทำงานสุดท้าย · รอบ {early.name}</p>
          <p className="mt-1 text-xs">HR เปิดให้คุณประเมินก่อน เพราะรอบจะเริ่มหลังวันทำงานสุดท้ายของคุณ — กรุณาส่งให้ครบภายใน <strong>{fmtThai(early.due_on)}</strong> · ความเห็นของคุณนับรวมในรอบนี้ ส่วนตัวคุณเองไม่ถูกประเมินในรอบนี้</p>
        </div>
        {await InReviewPhase({ cycle: { id: early.id } as CycleRow, me })}
        {bottom}
      </ReviewShell>
    );
  }

  if (!cycle) {
    const [ann] = await getSql()<{ id: string }[]>`
      SELECT c.id::text FROM review_cycles c JOIN review_cycle_steps s ON s.cycle_id = c.id AND s.step = 'announce' AND s.done_at IS NOT NULL
      WHERE c.status = 'draft' AND NOT c.is_test ORDER BY c.start_date DESC LIMIT 1`;
    const announced = ann ? await getScheduleCycle(ann.id) : null;
    // Not announced yet: still tell people whether they're in the coming round (owner 2026-12-09).
    const [next] = announced ? [] : await getSql()<{ id: string }[]>`
      SELECT id::text FROM review_cycles WHERE status = 'draft' AND NOT is_test ORDER BY start_date DESC LIMIT 1`;
    const upcoming = announced ?? (next ? await getScheduleCycle(next.id) : null);
    if (upcoming) {
      return (
        <ReviewShell title={TITLE} subtitle={SUBTITLE}>
          {top}
          {await AnnouncedCard({ cycle: upcoming, me, announced: !!announced })}
          {bottom}
        </ReviewShell>
      );
    }
    return (
      <ReviewShell title={TITLE} subtitle={SUBTITLE}>
        {top}
        <EmptyCard icon={<CalendarClock size={32} />} title="ยังไม่มีรอบประเมินที่เปิดอยู่" message="เมื่อ HR เปิดรอบใหม่ คุณจะเห็นรายการที่นี่" />
        {bottom}
      </ReviewShell>
    );
  }

  const [meRow] = await getSql()<{ is_c_level: boolean }[]>`SELECT is_c_level FROM employees WHERE id = ${me}`;
  if (!meRow?.is_c_level && !(await isEligible(me, cycle.id))) {
    return (
      <ReviewShell title={TITLE} subtitle={SUBTITLE} cycle={cycle}>
        {top}
        <EmptyCard
          icon={<Info size={32} />}
          title="ยังไม่เข้าเกณฑ์รอบนี้"
          message={
            <>
              รอบ <strong>{cycle.name}</strong> รับเฉพาะคนที่ผ่านทดลองงานภายใน <strong>{cycle.probation_cutoff_date ?? "—"}</strong> — คุณจะเข้าร่วมรอบถัดไป
            </>
          }
        />
        {bottom}
      </ReviewShell>
    );
  }

  let body: React.ReactNode;
  if (cycle.phase === "peer_pick") body = await PeerPickPhase({ cycle, me, demo: !!viewer.demoOf });
  else if (cycle.phase === "peer_curate") body = await PeerCuratePhase({ cycle, me, leadership, reviewed: !meRow?.is_c_level });
  else if (cycle.phase === "in_review") body = await InReviewPhase({ cycle, me });
  else body = <EmptyCard message="ไม่พบสถานะรอบที่ตรงกัน" />;

  return (
    <ReviewShell title={TITLE} subtitle={SUBTITLE} cycle={cycle}>
      {top}
      {body}
      {bottom}
    </ReviewShell>
  );
}

// ---------------------------------------------------------------------------
// peer_pick
// ---------------------------------------------------------------------------
async function PeerPickPhase({ cycle, me, demo }: { cycle: CycleRow; me: number; demo: boolean }) {
  const sql = getSql();
  const picks = await sql<{ subject_id: number; peer_id: number; auto_matched: boolean }[]>`
    SELECT subject_id::int, peer_id::int, auto_matched FROM peer_selections
    WHERE cycle_id = ${cycle.id} AND source = 'employee_pick'`;

  const autoMine = picks.filter((p) => p.subject_id === me && p.auto_matched);
  if (autoMine.length > 0) {
    const people = await peopleByIds(autoMine.map((p) => p.peer_id));
    const matched = [...people.values()].sort((a, b) => a.name.localeCompare(b.name, "th"));
    return (
      <div className="space-y-4 rounded-2xl border border-border bg-surface p-6">
        <div className="flex items-center gap-2">
          <Sparkles size={18} className="text-primary" />
          <h2 className="text-lg font-bold">ระบบจับ peer ให้คุณแล้ว</h2>
        </div>
        <p className="text-xs leading-relaxed text-text-secondary">
          จากข้อมูลการทำงานร่วมกัน ระบบเลือก {matched.length} คนนี้ไว้เป็นผู้ประเมินคุณ — คุณไม่ต้องเลือกเอง หัวหน้าจะคัดให้เหลือ 3 คนในขั้นถัดไป
        </p>
        <ul className="space-y-2">
          {matched.map((m) => (
            <li key={m.id} className="flex items-center gap-3 rounded-xl border border-border bg-background p-3">
              <Avatar name={m.name} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{m.name}</p>
                <p className="truncate text-[11px] text-text-secondary">{roleLine(m)}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const pool = (await eligiblePeople(cycle.id)).filter((p) => p.id !== me);
  const countBy = new Map<number, number>();
  for (const p of picks) countBy.set(p.peer_id, (countBy.get(p.peer_id) ?? 0) + 1);
  const myPicks = picks.filter((p) => p.subject_id === me).map((p) => p.peer_id);
  const mine = (await peopleByIds([me])).get(me);
  const candidates: PeerCandidate[] = pool.map((p) => ({
    id: p.id,
    name: p.name,
    job_title: p.job_title,
    team_id: p.team_id,
    team_name: p.team_name,
    pick_count: countBy.get(p.id) ?? 0,
  }));

  return (
    <EnvelopeOnboarding cycleId={cycle.id} cycleName={cycle.name}>
      <PeerPicker
        cycleId={cycle.id}
        myEmployeeId={me}
        myTeamId={mine?.team_id ?? null}
        myTeamName={mine?.team_name ?? null}
        demo={demo}
        candidates={candidates}
        initialPicks={myPicks}
      />
    </EnvelopeOnboarding>
  );
}

// ---------------------------------------------------------------------------
// peer_curate
// ---------------------------------------------------------------------------
async function PeerCuratePhase({ cycle, me, leadership, reviewed }: { cycle: CycleRow; me: number; leadership: boolean; reviewed: boolean }) {
  const [r] = await getSql()<{ n: number }[]>`
    SELECT count(*)::int AS n FROM employees
    WHERE review_manager_id = ${me} AND id <> ${me} AND active = 1
      AND public.is_employee_eligible_for_cycle(id, ${cycle.id}::uuid)`;
  const reports = r?.n ?? 0;
  const showCurate = reports > 0 || leadership;
  return (
    <>
      {showCurate && (
        <div className="space-y-2 rounded-2xl border border-primary/20 bg-primary/5 p-5">
          <p className="text-sm font-bold">{leadership ? "คุณคอนเฟิร์มคนได้ (HR / C-Level)" : "คุณมีลูกน้องที่ต้องคอนเฟิร์มคน"}</p>
          <p className="text-xs text-text-secondary">
            {leadership
              ? "ระบบเลือกเพื่อนร่วมงานให้ทุกคนจาก ClickUp แล้ว — ในฐานะ HR / C-Level คุณคอนเฟิร์มหรือแก้ให้ใครก็ได้ในบริษัท"
              : `ระบบเลือกเพื่อนร่วมงานให้ลูกน้อง ${reports} คนของคุณจาก ClickUp แล้ว — กดปุ่มด้านล่างเพื่อคอนเฟิร์ม หรือเปลี่ยนคน / เลือกเพิ่มถ้าระบบหาไม่ครบ`}
          </p>
          <Link href="/performance-360/curate" className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white hover:opacity-90">
            <UserPlus size={13} />
            ไปที่หน้าคอนเฟิร์มคน
          </Link>
        </div>
      )}
      {reviewed && <EmptyCard
        icon={<Clock size={32} />}
        title="รอหัวหน้าคอนเฟิร์มรายชื่อ peer"
        message="ระบบเลือกเพื่อนร่วมงาน 3 คนที่จะประเมินคุณจากงานใน ClickUp แล้ว — หัวหน้ากำลังคอนเฟิร์ม เมื่อ HR เลื่อนไปขั้นถัดไป คุณจะเห็นรายการที่ต้องประเมินที่นี่"
      />}
    </>
  );
}

// ---------------------------------------------------------------------------
// in_review
// ---------------------------------------------------------------------------
async function InReviewPhase({ cycle, me }: { cycle: CycleRow; me: number }) {
  const assignments = await getSql()<{ id: string; subject_id: number; review_type: ReviewType; submitted_at: string | null }[]>`
    SELECT id::text, subject_id::int, review_type::text, submitted_at::text FROM review_assignments
    WHERE cycle_id = ${cycle.id} AND reviewer_id = ${me}`;
  if (assignments.length === 0) {
    return (
      <EmptyCard icon={<ClipboardCheck size={32} />} title="ยังไม่มีสิ่งที่ต้องประเมิน" message="รอบนี้ไม่มีแบบประเมินที่ผูกกับคุณ — ถ้าผิดพลาด แจ้ง HR" />
    );
  }
  const subjects = await peopleByIds(assignments.map((a) => a.subject_id));
  const done = assignments.filter((a) => a.submitted_at).length;
  const order: ReviewType[] = ["self", "downward", "upward", "peer"];

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3">
        <CheckCircle2 size={18} className="shrink-0 text-primary" />
        <p className="text-sm">
          ส่งแล้ว <strong>{done}</strong> · ค้าง <strong>{assignments.length - done}</strong> · รวม {assignments.length}
        </p>
      </div>
      <div className="space-y-4">
        {order.map((t) => {
          const list = assignments
            .filter((a) => a.review_type === t)
            .sort((a, b) => (subjects.get(a.subject_id)?.name ?? "").localeCompare(subjects.get(b.subject_id)?.name ?? "", "th"));
          if (!list.length) return null;
          return (
            <section key={t} className="space-y-2">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-secondary">
                {REVIEW_TYPE_LABEL_TH[t]} ({list.length})
              </h2>
              <ul className="space-y-2">
                {list.map((a) => {
                  const s = subjects.get(a.subject_id);
                  return (
                    <li key={a.id}>
                      <Link href={`/performance-360/${a.id}`} className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3 transition-colors hover:border-primary/40">
                        <Avatar name={s?.name ?? "?"} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold">{t === "self" ? "ประเมินตัวเอง" : s?.name ?? "Unknown"}</p>
                          <p className="truncate text-[11px] text-text-secondary">{roleLine(s)}</p>
                        </div>
                        {a.submitted_at ? (
                          <span className="shrink-0 rounded-full bg-green-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-green-700">ส่งแล้ว</span>
                        ) : (
                          <span className="shrink-0 rounded-full bg-orange-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-700">ค้าง</span>
                        )}
                        <ChevronRight size={14} className="shrink-0 text-text-secondary" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Shared cards
// ---------------------------------------------------------------------------
function AdminLinks({ inReview }: { inReview: boolean }) {
  const cls = "flex items-center gap-2 rounded-2xl border border-border bg-surface px-4 py-3 transition-colors hover:border-primary/40";
  return (
    <div className={`grid gap-2 ${inReview ? "sm:grid-cols-3" : "sm:grid-cols-1"}`}>
      <Link href="/performance-360/admin" className={cls}>
        <Settings2 size={16} className="shrink-0 text-primary" />
        <span className="flex-1 text-sm font-bold">จัดการรอบประเมิน (admin)</span>
        <ArrowUpRight size={14} className="shrink-0 text-text-secondary" />
      </Link>
      {inReview && (
        <>
          <Link href="/performance-360/progress" className={cls}>
            <ClipboardCheck size={16} className="shrink-0 text-primary" />
            <span className="flex-1 text-sm font-bold">ความคืบหน้า — ใครทำครบ/ใครขาด</span>
            <ArrowUpRight size={14} className="shrink-0 text-text-secondary" />
          </Link>
          <Link href="/performance-360/preview" className={cls}>
            <Sparkles size={16} className="shrink-0 text-primary" />
            <span className="flex-1 text-sm font-bold">พรีวิวคะแนนสด</span>
            <ArrowUpRight size={14} className="shrink-0 text-text-secondary" />
          </Link>
        </>
      )}
    </div>
  );
}

/** HR + C-Level only: closed cycles with links to everyone's results. */
async function ResultsCard({ employeeId }: { employeeId: number }) {
  const rows = await getSql()<{ id: string; name: string; summaries: number; mine: number | null }[]>`
    SELECT c.id::text, c.name,
           (SELECT count(*)::int FROM review_summaries s WHERE s.cycle_id = c.id) AS summaries,
           (SELECT overall_score::float8 FROM review_summaries s WHERE s.cycle_id = c.id AND s.subject_id = ${employeeId}) AS mine
    FROM review_cycles c WHERE c.status = 'closed' AND NOT c.is_test
    ORDER BY c.end_date DESC LIMIT 5`;
  if (!rows.length) return null;
  return (
    <div className="space-y-2 rounded-2xl border border-border bg-surface p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-secondary">ผลการประเมินรอบที่ปิดแล้ว (HR / C-Level)</p>
        <Link href="/performance-360/history" className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline">
          <HistoryIcon size={11} />
          ดูทั้งหมด
        </Link>
      </div>
      <ul className="space-y-1.5">
        {rows.map((c) => (
          <li key={c.id}>
            <Link href={`/performance-360/summary/${c.id}`} className="flex items-center gap-2 rounded-lg p-2 hover:bg-background">
              <BarChart3 size={14} className="shrink-0 text-primary" />
              <span className="flex-1 text-sm font-bold">{c.name}</span>
              <span className="text-xs text-text-secondary">
                {c.summaries} คน
                {c.mine != null && (
                  <>
                    {" "}
                    · ของคุณ <strong>{c.mine.toFixed(2)}</strong>
                  </>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Announced (draft with the "announce" step done): am I in, and are my details right?
// ---------------------------------------------------------------------------
type Rights = { reviews: boolean; reviewed: boolean; tone: "ok" | "partial" | "no"; headline: string; reason: string };

/** What this person may do in a round, and why — mirrors passes_review_rules / is_leaving_for_cycle. */
function rightsOf(
  p: { ok: boolean; passes: boolean; leaving: boolean; early: boolean; active: number; is_c_level: boolean; is_intern: boolean; email: string | null; probation_passed_on: string | null; hire_date: string | null; leaving_on: string | null } | undefined,
  cycle: ScheduleCycle,
): Rights {
  const no = (headline: string, reason: string): Rights => ({ reviews: false, reviewed: false, tone: "no", headline, reason });
  if (!p || !p.active) return no("รอบนี้คุณไม่อยู่ในการประเมิน", "ไม่พบข้อมูลพนักงานที่ยังทำงานอยู่ในระบบ HR — ติดต่อทีม HR");
  if (p.is_intern) return no("รอบนี้คุณไม่อยู่ในการประเมิน", "น้องฝึกงานไม่อยู่ในระบบประเมิน Performance 360");
  if (!(p.email ?? "").toLowerCase().endsWith("@foretoday.asia")) return no("รอบนี้คุณไม่อยู่ในการประเมิน", "ใช้ได้เฉพาะพนักงานที่มีอีเมล @foretoday.asia — แจ้งทีม HR ให้อัปเดตอีเมลใน ForeTeam");
  if (p.is_c_level) return { reviews: true, reviewed: false, tone: "partial", headline: "คุณร่วมประเมินคนอื่นในรอบนี้", reason: "C-Level ประเมินคนอื่นได้ แต่ไม่ถูกประเมินในรอบนี้" };
  if (!p.passes) {
    const when = p.probation_passed_on ?? (p.hire_date ? addDays(p.hire_date, 119) : null);
    return no(
      "รอบนี้คุณยังไม่เข้าเกณฑ์",
      `รอบนี้รับเฉพาะคนที่ผ่านทดลองงานภายใน ${thaiDate(cycle.probation_cutoff_date)}${when ? ` — ของคุณคือ ${thaiDate(when)}` : ""} ยังไม่ผ่านโปรจะยังไม่ประเมินและไม่ถูกประเมิน เจอกันรอบถัดไป`,
    );
  }
  if (p.leaving) return {
    reviews: p.early, reviewed: false, tone: "partial",
    headline: p.early ? "คุณประเมินคนอื่นก่อนวันทำงานสุดท้าย" : "รอบนี้คุณไม่ถูกประเมิน",
    reason: p.early
      ? `HR เปิดให้คุณประเมินก่อน ส่งให้ครบก่อน ${thaiDate(p.leaving_on)} · ตัวคุณไม่ถูกประเมินในรอบนี้`
      : `วันทำงานสุดท้ายของคุณ (${thaiDate(p.leaving_on)}) อยู่ก่อนวันประกาศผล — HR จะเปิดให้ประเมินคนอื่นก่อนวันนั้น`,
  };
  return { reviews: true, reviewed: true, tone: "ok", headline: "คุณมีสิทธิ์เข้าร่วมรอบนี้", reason: `ช่วงประเมิน ${thaiDate(cycle.review_on)} – ${thaiDate(cycle.review_due)} · ระบบจะส่งอีเมลพร้อมลิงก์แบบประเมินให้เมื่อถึงวัน` };
}

async function AnnouncedCard({ cycle, me, announced = true }: { cycle: ScheduleCycle; me: number; announced?: boolean }) {
  const [p] = await getSql()<{ name: string; job_title: string | null; team_id: string | null; job_family: string | null; job_level: string | null; hire_date: string | null; supervisor: string | null;
    passes: boolean; leaving: boolean; early: boolean; active: number; is_c_level: boolean; is_intern: boolean; email: string | null; probation_passed_on: string | null; leaving_on: string | null; ok: boolean }[]>`
    SELECT e.name, e.job_title, e.team_id, e.job_family, e.job_level, e.hire_date::text, s.name AS supervisor,
           public.is_employee_eligible_for_cycle(e.id, ${cycle.id}::uuid) AS ok,
           public.passes_review_rules(e.id, ${cycle.id}::uuid) AS passes,
           public.is_leaving_for_cycle(e.id, ${cycle.id}::uuid) AS leaving,
           EXISTS (SELECT 1 FROM review_early_reviewers r WHERE r.cycle_id = ${cycle.id}::uuid AND r.employee_id = e.id) AS early,
           e.active::int AS active, coalesce(e.is_c_level, false) AS is_c_level, coalesce(e.is_intern, false) AS is_intern, e.email,
           e.probation_passed_on::text AS probation_passed_on, e.leaving_on::text AS leaving_on
    FROM employees e LEFT JOIN employees s ON s.id = e.review_manager_id AND s.id <> e.id WHERE e.id = ${me}`;
  const fixBy = thaiDate(addDays(cycle.curate_on, -1));
  const r = rightsOf(p, cycle);
  const box = r.tone === "ok" ? "border-green-200 bg-green-50" : r.tone === "partial" ? "border-sky-200 bg-sky-50" : "border-amber-200 bg-amber-50";
  const ink = r.tone === "ok" ? "text-green-900" : r.tone === "partial" ? "text-sky-900" : "text-amber-900";
  const row = (k: string, v: React.ReactNode) => (
    <div className="flex justify-between gap-3 border-b border-border py-1.5 text-sm last:border-0">
      <span className="text-text-secondary">{k}</span>
      <span className="text-right font-medium">{v}</span>
    </div>
  );
  return (
    <div className="space-y-4">
      <div className={`rounded-2xl border p-5 ${box}`}>
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-secondary">
          {announced ? `ประกาศรอบ ${cycle.name}` : `รอบถัดไป · ${cycle.name} · เปิดรอบ ${thaiDate(cycle.announce_on)}`}
        </p>
        <p className={`mt-1 inline-flex items-center gap-2 text-lg font-bold ${ink}`}>
          {r.tone === "ok" ? <CheckCircle2 size={20} /> : <Info size={20} />}
          {r.headline}
        </p>
        <div className="mt-2 flex flex-wrap gap-2 text-xs font-bold">
          <span className={`rounded-full px-2.5 py-1 ${r.reviews ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-500"}`}>{r.reviews ? "✓" : "✕"} ประเมินคนอื่น</span>
          <span className={`rounded-full px-2.5 py-1 ${r.reviewed ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-500"}`}>{r.reviewed ? "✓" : "✕"} ถูกประเมิน</span>
        </div>
        <p className="mt-2 text-xs">{r.reason}</p>
      </div>
      <div className="rounded-2xl border border-border bg-surface p-5">
        <p className="mb-2 text-sm font-bold">เช็คข้อมูลของคุณ</p>
        {row("ชื่อ", p?.name ?? "—")}
        {row("ตำแหน่ง", p?.job_title ?? "—")}
        {row("ทีม", teamNameOf(p?.team_id) ?? "—")}
        {row("กลุ่มงาน · ระดับ", `${familyLabel(p?.job_family)} · ${levelLabel(p?.job_level)}`)}
        {row("หัวหน้า", p?.supervisor ?? "—")}
        {row("วันเริ่มงาน", thaiDate(p?.hire_date ?? null))}
        <p className="mt-3 rounded-lg bg-orange-50 px-3 py-2 text-xs text-orange-900">ถ้ามีข้อมูลไม่ถูกต้อง แจ้งทีม HR ภายใน <strong>{fixBy}</strong> — คำถามที่คุณจะได้รับขึ้นกับทีมและระดับนี้</p>
      </div>
      <div className="rounded-2xl border border-border bg-surface p-5 text-sm">
        <p className="mb-2 font-bold">กำหนดการ</p>
        {row("หัวหน้าคอนเฟิร์มคนที่จะประเมิน", thaiDate(cycle.curate_on))}
        {row("เริ่มประเมิน", thaiDate(cycle.review_on))}
        {row("วันสุดท้ายของการประเมิน", thaiDate(cycle.review_due))}
        {row("ประกาศผล", thaiDate(cycle.result_on))}
      </div>
    </div>
  );
}

const fmtThai = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" });
