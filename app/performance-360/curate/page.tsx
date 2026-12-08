import { Info } from "lucide-react";
import { getSql } from "@/lib/pg";
import { DemoNotice } from "@/components/perf-ui";
import { ManagerCuration, type CurationCandidate, type CurationReport } from "@/components/reviews/manager-curation";
import { EmptyCard, ReviewShell } from "@/components/reviews/shell";
import { eligiblePeople, getActiveCycle, isLeadership, requireViewer } from "@/lib/review-360";

export const metadata = { title: "คัด peer · Performance 360" };
export const dynamic = "force-dynamic";

const BACK = { href: "/performance-360", label: "กลับไป Performance 360" };

/**
 * Manager curation (peer_curate phase): a manager narrows each direct report's 5 picks to 3 (or swaps
 * in someone else). Leadership (admin + executive) may curate anyone.
 */
export default async function CuratePage() {
  const viewer = await requireViewer();
  const cycle = await getActiveCycle();
  const leadership = isLeadership(viewer);

  if (!cycle) {
    return (
      <ReviewShell title="คัดรายชื่อ peer" back={BACK}>
        <EmptyCard icon={<Info size={28} />} message="ยังไม่มีรอบประเมินที่เปิดอยู่" />
      </ReviewShell>
    );
  }
  if (cycle.phase !== "peer_curate") {
    return (
      <ReviewShell title="คัดรายชื่อ peer" back={BACK} cycle={cycle}>
        <EmptyCard icon={<Info size={28} />} message="หน้านี้เปิดใช้เฉพาะช่วงที่รอบอยู่ในขั้นหัวหน้าคัด peer" />
      </ReviewShell>
    );
  }

  const eligible = await eligiblePeople(cycle.id);
  const reports = eligible.filter((e) => e.id !== viewer.employeeId && (leadership || e.supervisor_id === viewer.employeeId));

  if (reports.length === 0) {
    return (
      <ReviewShell title="คัดรายชื่อ peer" back={BACK} cycle={cycle}>
        <EmptyCard
          icon={<Info size={28} />}
          message={leadership ? "ยังไม่มีคนที่เข้าเกณฑ์รอบนี้" : "ไม่มีลูกน้องของคุณที่เข้าเกณฑ์รอบนี้ (ยังไม่ผ่านทดลองงานตามวันตัด)"}
        />
      </ReviewShell>
    );
  }

  const picks = await getSql()<{ subject_id: number; peer_id: number; source: string }[]>`
    SELECT subject_id::int, peer_id::int, source::text FROM peer_selections WHERE cycle_id = ${cycle.id}`;
  const pickCount = new Map<number, number>();
  for (const p of picks) if (p.source === "employee_pick") pickCount.set(p.peer_id, (pickCount.get(p.peer_id) ?? 0) + 1);

  const pool: CurationCandidate[] = eligible.map((e) => ({
    id: e.id,
    name: e.name,
    job_title: e.job_title,
    team_name: e.team_name,
    pick_count: pickCount.get(e.id) ?? 0,
  }));
  const poolById = new Map(pool.map((c) => [c.id, c]));

  const curation: CurationReport[] = reports.map((r) => ({
    id: r.id,
    name: r.name,
    job_title: r.job_title,
    team_name: r.team_name,
    employee_picks: picks
      .filter((p) => p.subject_id === r.id && p.source === "employee_pick")
      .map((p) => poolById.get(p.peer_id))
      .filter((c): c is CurationCandidate => !!c),
    manager_picks: picks.filter((p) => p.subject_id === r.id && p.source === "manager_pick").map((p) => p.peer_id),
  }));
  // Direct reports first, then everyone else (leadership view), by name.
  curation.sort((a, b) => {
    const am = reports.find((r) => r.id === a.id)?.supervisor_id === viewer.employeeId ? 0 : 1;
    const bm = reports.find((r) => r.id === b.id)?.supervisor_id === viewer.employeeId ? 0 : 1;
    return am - bm || a.name.localeCompare(b.name, "th");
  });

  return (
    <ReviewShell title="คัดรายชื่อ peer" back={BACK} cycle={cycle} wide>
      <DemoNotice demoOf={viewer.demoOf} email={viewer.email} />
      <ManagerCuration cycleId={cycle.id} cycleName={cycle.name} reports={curation} pool={pool} readOnly={!!viewer.demoOf} isLeadership={leadership} />
    </ReviewShell>
  );
}
