import { Info } from "lucide-react";
import { peerSets } from "@/lib/peer-bot";
import { DemoNotice } from "@/components/perf-ui";
import { ManagerCuration, type CurationCandidate, type CurationReport } from "@/components/reviews/manager-curation";
import { EmptyCard, ReviewShell } from "@/components/reviews/shell";
import { eligiblePeople, getActiveCycle, realAccess, requireViewer } from "@/lib/review-360";

export const metadata = { title: "คอนเฟิร์ม peer · Performance 360" };
export const dynamic = "force-dynamic";

const BACK = { href: "/performance-360", label: "กลับไป Performance 360" };

/**
 * Manager confirmation (peer_curate phase): the bot proposed 3 peers per person from ClickUp; the manager
 * confirms or swaps / fills the gaps (max PEER_REVIEW_MAX peer reviews per person). Leadership may confirm anyone.
 */
export default async function CuratePage() {
  const viewer = await requireViewer();
  const cycle = await getActiveCycle();
  const leadership = (await realAccess()).calibrator;

  if (!cycle) {
    return (
      <ReviewShell title="คอนเฟิร์ม peer" back={BACK}>
        <EmptyCard icon={<Info size={28} />} message="ยังไม่มีรอบประเมินที่เปิดอยู่" />
      </ReviewShell>
    );
  }
  if (cycle.phase !== "peer_curate") {
    return (
      <ReviewShell title="คอนเฟิร์ม peer" back={BACK} cycle={cycle}>
        <EmptyCard icon={<Info size={28} />} message="หน้านี้เปิดใช้เฉพาะช่วงที่รอบอยู่ในขั้นหัวหน้าคอนเฟิร์ม peer" />
      </ReviewShell>
    );
  }

  const eligible = await eligiblePeople(cycle.id);
  const reports = eligible.filter((e) => e.id !== viewer.employeeId && (leadership || e.supervisor_id === viewer.employeeId));

  if (reports.length === 0) {
    return (
      <ReviewShell title="คอนเฟิร์ม peer" back={BACK} cycle={cycle}>
        <EmptyCard
          icon={<Info size={28} />}
          message={leadership ? "ยังไม่มีคนที่เข้าเกณฑ์รอบนี้" : "ไม่มีลูกน้องของคุณที่เข้าเกณฑ์รอบนี้ (ยังไม่ผ่านทดลองงานตามวันตัด)"}
        />
      </ReviewShell>
    );
  }

  const { confirmed, proposed, loadOf } = await peerSets(cycle.id);

  const pool: CurationCandidate[] = eligible.map((e) => ({
    id: e.id,
    name: e.name,
    job_title: e.job_title,
    team_name: e.team_name,
    pick_count: loadOf(e.id),
  }));
  const poolById = new Map(pool.map((c) => [c.id, c]));

  const curation: CurationReport[] = reports.map((r) => ({
    id: r.id,
    name: r.name,
    job_title: r.job_title,
    team_name: r.team_name,
    employee_picks: (proposed.get(r.id) ?? []).map((id) => poolById.get(id)).filter((c): c is CurationCandidate => !!c),
    manager_picks: confirmed.get(r.id) ?? [],
    exclude: eligible.filter((e) => e.id === r.supervisor_id || e.supervisor_id === r.id).map((e) => e.id),
  }));
  // Direct reports first, then everyone else (leadership view), by name.
  curation.sort((a, b) => {
    const am = reports.find((r) => r.id === a.id)?.supervisor_id === viewer.employeeId ? 0 : 1;
    const bm = reports.find((r) => r.id === b.id)?.supervisor_id === viewer.employeeId ? 0 : 1;
    return am - bm || a.name.localeCompare(b.name, "th");
  });

  return (
    <ReviewShell title="คอนเฟิร์ม peer" back={BACK} cycle={cycle} wide>
      <DemoNotice demoOf={viewer.demoOf} email={viewer.email} />
      <ManagerCuration cycleId={cycle.id} cycleName={cycle.name} reports={curation} pool={pool} readOnly={!!viewer.demoOf} isLeadership={leadership} />
    </ReviewShell>
  );
}
