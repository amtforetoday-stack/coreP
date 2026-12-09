import Link from "next/link";
import { ArrowUpRight, BarChart3, CalendarClock, CheckCircle2, ChevronRight, ClipboardCheck, Clock, History as HistoryIcon, Info, Settings2, Sparkles, UserPlus } from "lucide-react";
import { getSql } from "@/lib/pg";
import { DemoNotice } from "@/components/perf-ui";
import { PeerPicker, type PeerCandidate } from "@/components/reviews/peer-picker";
import { EnvelopeOnboarding } from "@/components/reviews/envelope-onboarding";
import { Avatar, EmptyCard, ReviewShell } from "@/components/reviews/shell";
import { REVIEW_TYPE_LABEL_TH, type ReviewType } from "@/lib/review-constants";
import { eligiblePeople, getActiveCycle, isEligible, isLeadership, peopleByIds, requireViewer, roleLine, type CycleRow } from "@/lib/review-360";

export const metadata = { title: "Performance 360 · ForeToday" };
export const dynamic = "force-dynamic";

const TITLE = "Performance 360";
const SUBTITLE = "ประเมิน 360° ทุกครึ่งปี — ตัวเอง · เพื่อนร่วมงาน · หัวหน้า · ลูกน้อง";

export default async function Performance360Page() {
  const viewer = await requireViewer();
  const me = viewer.employeeId;
  const leadership = isLeadership(viewer);
  const admin = viewer.role === "admin" && !viewer.demoOf;
  const cycle = await getActiveCycle();

  const top = (
    <>
      <DemoNotice demoOf={viewer.demoOf} email={viewer.email} />
      {admin && <AdminLinks inReview={cycle?.phase === "in_review"} />}
    </>
  );
  const bottom = leadership ? <ResultsCard employeeId={me} /> : null;

  if (!cycle) {
    return (
      <ReviewShell title={TITLE} subtitle={SUBTITLE}>
        {top}
        <EmptyCard icon={<CalendarClock size={32} />} title="ยังไม่มีรอบประเมินที่เปิดอยู่" message="เมื่อ HR เปิดรอบใหม่ คุณจะเห็นรายการที่นี่" />
        {bottom}
      </ReviewShell>
    );
  }

  if (!(await isEligible(me, cycle.id))) {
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
  else if (cycle.phase === "peer_curate") body = await PeerCuratePhase({ cycle, me, leadership });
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
async function PeerCuratePhase({ cycle, me, leadership }: { cycle: CycleRow; me: number; leadership: boolean }) {
  const [r] = await getSql()<{ n: number }[]>`
    SELECT count(*)::int AS n FROM employees
    WHERE supervisor_id = ${me} AND id <> ${me} AND active = 1
      AND public.is_employee_eligible_for_cycle(id, ${cycle.id}::uuid)`;
  const reports = r?.n ?? 0;
  const showCurate = reports > 0 || leadership;
  return (
    <>
      {showCurate && (
        <div className="space-y-2 rounded-2xl border border-primary/20 bg-primary/5 p-5">
          <p className="text-sm font-bold">{leadership ? "คุณคอนเฟิร์ม peer ได้ (ผู้บริหาร)" : "คุณมีลูกน้องที่ต้องคอนเฟิร์ม peer"}</p>
          <p className="text-xs text-text-secondary">
            {leadership
              ? "ระบบเลือกเพื่อนร่วมงานให้ทุกคนจาก ClickUp แล้ว — ในฐานะผู้บริหาร คุณคอนเฟิร์ม/แก้ให้ใครก็ได้ในบริษัท"
              : `ระบบเลือกเพื่อนร่วมงานให้ลูกน้อง ${reports} คนของคุณจาก ClickUp แล้ว — กดปุ่มด้านล่างเพื่อคอนเฟิร์ม หรือเปลี่ยนคน / เลือกเพิ่มถ้าระบบหาไม่ครบ`}
          </p>
          <Link href="/performance-360/curate" className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white hover:opacity-90">
            <UserPlus size={13} />
            ไปที่หน้าคอนเฟิร์ม peer
          </Link>
        </div>
      )}
      <EmptyCard
        icon={<Clock size={32} />}
        title="รอหัวหน้าคอนเฟิร์มรายชื่อ peer"
        message="ระบบเลือกเพื่อนร่วมงาน 3 คนที่จะประเมินคุณจากงานใน ClickUp แล้ว — หัวหน้ากำลังคอนเฟิร์ม เมื่อ HR เลื่อนไปขั้นถัดไป คุณจะเห็นรายการที่ต้องประเมินที่นี่"
      />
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

/** Leadership only (admin + executive): closed cycles with links to the results. */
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
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-secondary">ผลการประเมินรอบที่ปิดแล้ว (ผู้บริหาร)</p>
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
