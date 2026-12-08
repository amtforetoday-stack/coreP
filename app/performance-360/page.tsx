import { redirect } from "next/navigation";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  History as HistoryIcon,
  Info,
  UserPlus,
} from "lucide-react";
import { getViewer } from "@/lib/demo";
import {
    checkEligibility,
  getMyAssignments,
  getSubjectsByIds,
  getMyPeerSelections,
  getClosedSummariesForEmployee,
  getAllEligibleEmployees,
  getDirectReports,
  getEmployeeById,
  getEmployeeByEmail,
} from "@/lib/review-db";
import { REVIEW_TYPE_LABEL_TH, type ReviewType } from "@/lib/review-utils";
import { PeerPickerV2Client } from "@/components/reviews/peer-picker-v2-client";
import { EnvelopeOnboarding } from "@/components/reviews/envelope-onboarding";
import { getTeam } from "@/lib/teams";
import { cycleFor, participantIds } from "@/lib/review-test";

export const metadata = { title: "Performance 360 · ForeToday" };

export default async function ReviewsPage() {
  // view-as (demo) shows the page as that person, like the rest of the site
  const session = await getViewer();
  if (!session) redirect("/login");

  let employeeId = session.employeeId;
  if (!employeeId) {
    // JWT may predate the employeeId field — look up by email as fallback
    const empByEmail = await getEmployeeByEmail(session.email);
    if (!empByEmail) {
      return (
        <Shell>
          <EmptyCard message="ไม่พบข้อมูลพนักงานของคุณในระบบ กรุณาติดต่อ HR" />
        </Shell>
      );
    }
    employeeId = empByEmail.id;
  }

  type SummaryRow = { cycle_id: string; overall_score: number | null; computed_at: Date; cycle_name: string; cycle_end_date: string };
  let cycle: Awaited<ReturnType<typeof cycleFor>> = null;
  let closedSummaries: SummaryRow[] = [];
  try {
    const [c, s] = await Promise.all([
      cycleFor(employeeId),
      getClosedSummariesForEmployee(employeeId),
    ]);
    cycle = c;
    closedSummaries = Array.from(s);
  } catch {
    // DB tables not yet migrated — show setup message
    return (
      <Shell>
        <EmptyCard
          icon={<CalendarClock size={32} />}
          title="ระบบกำลังเตรียมพร้อม"
          message="ฐานข้อมูล Review ยังไม่ได้ติดตั้ง กรุณาแจ้ง Admin เพื่อ run migration"
        />
      </Shell>
    );
  }

  if (!cycle) {
    return (
      <Shell>
        <PastSummariesList closedSummaries={closedSummaries} />
        <EmptyCard
          icon={<CalendarClock size={32} />}
          title="ยังไม่มี review cycle เปิดใช้งาน"
          message="เมื่อ HR เปิด cycle ใหม่ คุณจะเห็นรายการที่นี่"
        />
      </Shell>
    );
  }

  const eligible = cycle.is_test ? true : await checkEligibility(employeeId, cycle.id).catch(() => false);

  if (!eligible) {
    return (
      <Shell cycle={cycle}>
        <EmptyCard
          icon={<Info size={32} />}
          title="ยังไม่เข้าเกณฑ์รอบนี้"
          message={
            <>
              รอบ <strong>{cycle.name}</strong> รับเฉพาะคนที่ผ่านทดลองงานก่อน{" "}
              <strong>{cycle.probation_cutoff_date ?? "—"}</strong>. คุณจะเข้าร่วมรอบถัดไปแทน
            </>
          }
        />
      </Shell>
    );
  }

  // ── peer_pick phase ───────────────────────────────────────────────────────
  if (cycle.phase === "peer_pick") {
    const members = cycle.is_test ? new Set(await participantIds(cycle.id)) : null;
    const [allPeersRaw, myPicks, myInfo] = await Promise.all([
      getAllEligibleEmployees(cycle.id),
      getMyPeerSelections(cycle.id, employeeId, "employee_pick"),
      getEmployeeById(employeeId),
    ]);

    // test round: only its participants can be picked
    const allPeers = members ? allPeersRaw.filter((e) => members.has(e.id)) : allPeersRaw;
    const peerPool = allPeers.filter((e) => e.id !== employeeId);
    const myPickIds = myPicks.map((p) => p.peer_id);
    const myTeamId = myInfo?.team_id ?? null;

    return (
      <Shell cycle={cycle}>
        <EnvelopeOnboarding cycleId={cycle.id} cycleName={cycle.name}>
          <PeerPickerV2Client
            cycleId={cycle.id}
            myEmployeeId={employeeId}
            myTeamId={myTeamId}
            myTeamName={myTeamId ? getTeam(myTeamId)?.name ?? myTeamId : null}
            demo={!!session.demoOf && !cycle.is_test}
            candidates={peerPool.map((e) => ({
              id: e.id,
              name: e.name,
              job_title: e.job_title,
              team_id: e.team_id,
              team_name: e.team_name ?? (e.team_id ? getTeam(e.team_id)?.name ?? null : null),
            }))}
            initialPicks={myPickIds}
          />
        </EnvelopeOnboarding>
      </Shell>
    );
  }

  // ── peer_curate phase ─────────────────────────────────────────────────────
  if (cycle.phase === "peer_curate") {
    const reports = await getDirectReports(employeeId);
    const isAdmin = session.role === "admin" || (cycle.is_test && session.realRole === "admin" && !session.demoOf);
    const showCurate = reports.length > 0 || isAdmin;

    return (
      <Shell cycle={cycle}>
        {showCurate && (
          <div className="bg-primary/5 border border-primary/20 rounded-2xl p-5 space-y-2">
            <p className="text-sm font-bold">
              {isAdmin ? "คุณคัดชื่อ peer ได้ทั้งบริษัท (Admin)" : "คุณมีลูกน้องที่ต้องคัดชื่อ peer"}
            </p>
            <p className="text-xs text-text-secondary">
              {isAdmin
                ? "ในฐานะ Admin คุณคัด peer ได้ให้ใครก็ได้ในบริษัท"
                : `รอบนี้คุณเป็นหัวหน้าให้ ${reports.length} คน — กดปุ่มด้านล่างเพื่อคัดจาก 5 → 3`}
            </p>
            <Link
              href="/performance-360/curate"
              className="inline-flex items-center gap-1.5 bg-primary text-white font-bold py-2 px-4 rounded-lg hover:bg-primary/80 text-xs"
            >
              <UserPlus size={13} />
              ไปที่ Manager curation
            </Link>
          </div>
        )}
        <EmptyCard
          icon={<Clock size={32} />}
          title="รอ manager คัดรายชื่อ peer"
          message="Peer picks ของคุณส่งไปแล้ว — หัวหน้ากำลังคัดเลือก 3 จาก 5 คน"
        />
      </Shell>
    );
  }

  // ── in_review phase ───────────────────────────────────────────────────────
  if (cycle.phase === "in_review") {
    const assignments = await getMyAssignments(cycle.id, employeeId);

    if (assignments.length === 0) {
      return (
        <Shell cycle={cycle}>
          <EmptyCard
            icon={<ClipboardCheck size={32} />}
            title="ยังไม่มีสิ่งที่ต้องประเมิน"
            message="Cycle นี้ไม่มี assignments ที่ผูกกับคุณ — ถ้าผิดพลาดแจ้ง HR"
          />
        </Shell>
      );
    }

    const subjectIds = [...new Set(assignments.map((a) => a.subject_id))];
    const subjects = await getSubjectsByIds(subjectIds);
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));

    const pending = assignments.filter((a) => !a.submitted_at);
    const done = assignments.filter((a) => a.submitted_at);

    const byType: Record<ReviewType, typeof assignments> = {
      self:     assignments.filter((a) => a.review_type === "self"),
      peer:     assignments.filter((a) => a.review_type === "peer"),
      upward:   assignments.filter((a) => a.review_type === "upward"),
      downward: assignments.filter((a) => a.review_type === "downward"),
    };

    return (
      <Shell cycle={cycle}>
        <div className="flex items-center gap-3 flex-wrap bg-primary/5 border border-primary/20 rounded-2xl px-4 py-3">
          <CheckCircle2 size={18} className="text-primary shrink-0" />
          <p className="text-sm">
            <strong>{done.length}</strong> submitted ·{" "}
            <strong>{pending.length}</strong> pending · รวม {assignments.length}
          </p>
        </div>

        <div className="space-y-4">
          {(["self", "downward", "upward", "peer"] as ReviewType[]).map((t) =>
            byType[t].length === 0 ? null : (
              <section key={t} className="space-y-2">
                <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-secondary">
                  {REVIEW_TYPE_LABEL_TH[t]} ({byType[t].length})
                </h2>
                <ul className="space-y-2">
                  {byType[t].map((a) => {
                    const subj = subjectMap.get(a.subject_id);
                    const submitted = !!a.submitted_at;
                    return (
                      <li key={a.id}>
                        <Link
                          href={`/performance-360/${a.id}`}
                          className="flex items-center gap-3 bg-surface border border-border rounded-xl p-3 hover:border-primary/40 transition-colors"
                        >
                          <div className="w-9 h-9 rounded-full bg-background border border-border flex items-center justify-center shrink-0">
                            <span className="text-xs font-bold text-text-secondary">
                              {(subj?.name ?? "?")[0].toUpperCase()}
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold truncate">
                              {subj?.name ?? "Unknown"}
                            </p>
                            <p className="text-[11px] text-text-secondary truncate">
                              {subj?.job_title ?? "—"}
                            </p>
                          </div>
                          {submitted ? (
                            <span className="text-[10px] font-bold uppercase tracking-wider text-green-700 bg-green-50 px-1.5 py-0.5 rounded-full shrink-0">
                              Submitted
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold uppercase tracking-wider text-orange-700 bg-orange-50 px-1.5 py-0.5 rounded-full shrink-0">
                              Pending
                            </span>
                          )}
                          <ChevronRight size={14} className="text-text-secondary shrink-0" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ),
          )}
        </div>
      </Shell>
    );
  }

  return (
    <Shell cycle={cycle}>
      <EmptyCard message="ไม่พบสถานะ cycle ที่ตรงกัน" />
    </Shell>
  );
}

// ── Layout helpers ────────────────────────────────────────────────────────────

function Shell({
  children,
  cycle,
}: {
  children: React.ReactNode;
  cycle?: {
    name: string;
    phase: string | null;
    probation_cutoff_date: string | null;
    start_date: string;
    end_date: string;
    is_test?: boolean;
  };
}) {
  return (
    <div className="space-y-6 max-w-2xl mx-auto w-full">
      <header>
        <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-tight mb-1">
          Performance 360
        </h1>
        <p className="text-text-secondary text-sm">
          Semi-annual 360° review — self · peer · upward · downward
        </p>
        {cycle && (
          <div className="mt-3 inline-flex flex-wrap items-center gap-2 px-3 py-2 bg-surface border border-border rounded-xl text-xs">
            <CalendarClock size={13} className="text-primary" />
            <strong>{cycle.name}</strong>
            {cycle.is_test && (
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded-full">รอบทดสอบ</span>
            )}
            {cycle.phase && (
              <span className="text-[10px] font-bold uppercase tracking-wider text-primary bg-primary/10 px-1.5 py-0.5 rounded-full">
                {cycle.phase.replace(/_/g, " ")}
              </span>
            )}
            <span className="text-text-secondary">
              · {cycle.start_date} → {cycle.end_date}
            </span>
          </div>
        )}
      </header>
      {children}
    </div>
  );
}

function PastSummariesList({
  closedSummaries,
}: {
  closedSummaries: {
    cycle_id: string;
    overall_score: number | null;
    cycle_name: string;
    cycle_end_date: string;
  }[];
}) {
  if (closedSummaries.length === 0) return null;
  return (
    <div className="bg-surface border border-border rounded-2xl p-5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-secondary">
          รอบก่อนหน้าของคุณ
        </p>
        <Link
          href="/performance-360/history"
          className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline"
        >
          <HistoryIcon size={11} />
          ดูทั้งหมด
        </Link>
      </div>
      <ul className="space-y-1.5">
        {closedSummaries.map((s) => (
          <li key={s.cycle_id}>
            <Link
              href={`/performance-360/summary/${s.cycle_id}`}
              className="flex items-center gap-2 hover:bg-background p-2 rounded-lg"
            >
              <ArrowUpRight size={14} className="text-primary shrink-0" />
              <span className="text-sm font-bold flex-1">{s.cycle_name}</span>
              <span className="text-xs text-text-secondary">
                overall{" "}
                <strong>
                  {s.overall_score != null
                    ? Number(s.overall_score).toFixed(2)
                    : "—"}
                </strong>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function EmptyCard({
  icon,
  title,
  message,
}: {
  icon?: React.ReactNode;
  title?: string;
  message: React.ReactNode;
}) {
  return (
    <div className="bg-surface border border-border rounded-2xl p-10 text-center space-y-2">
      {icon && (
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-primary/10 text-primary mb-2">
          {icon}
        </div>
      )}
      {title && <h2 className="font-bold text-lg">{title}</h2>}
      <p className="text-sm text-text-secondary max-w-md mx-auto">{message}</p>
    </div>
  );
}
