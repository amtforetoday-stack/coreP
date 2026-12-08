import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getViewer } from "@/lib/demo";
import { cycleFor, participantIds } from "@/lib/review-test";
import {
  getDirectReports,
  getMyPeerSelections,
  getSubjectsByIds,
} from "@/lib/review-db";
import { CurateClient } from "@/components/reviews/curate-client";

export const metadata = { title: "Manager Curation · ForeToday" };

export default async function CuratePage() {
  const session = await getViewer();
  if (!session) redirect("/login");

  const employeeId = session.employeeId;
  if (!employeeId) redirect("/performance-360");

  const cycle = await cycleFor(employeeId);
  if (!cycle || cycle.phase !== "peer_curate") {
    return (
      <div className="max-w-2xl space-y-6">
        <Link href="/performance-360" className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-text">
          <ArrowLeft size={14} /> กลับ
        </Link>
        <div className="bg-surface border border-border rounded-2xl p-10 text-center">
          <p className="text-sm text-text-secondary">ไม่อยู่ใน phase peer_curate</p>
        </div>
      </div>
    );
  }

  // Get direct reports (or all employees if admin)
  // test round: the real admin (not in view-as) curates every participant; otherwise your own direct reports
  const members = cycle.is_test ? new Set(await participantIds(cycle.id)) : null;
  const adminAll = !!members && session.realRole === "admin" && !session.demoOf;
  const reports = adminAll
    ? await getSubjectsByIds([...members!])
    : (await getDirectReports(employeeId)).filter((r) => !members || members.has(r.id));

  if (reports.length === 0) {
    return (
      <div className="max-w-2xl space-y-6">
        <Link href="/performance-360" className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-text">
          <ArrowLeft size={14} /> กลับ
        </Link>
        <div className="bg-surface border border-border rounded-2xl p-10 text-center">
          <p className="text-sm text-text-secondary">คุณไม่มีลูกน้องที่ต้องคัดชื่อ peer</p>
        </div>
      </div>
    );
  }

  // Load employee picks for each report
  const reportData = await Promise.all(
    reports.map(async (r) => {
      const empPicks = await getMyPeerSelections(cycle.id, r.id, "employee_pick");
      const manPicks = await getMyPeerSelections(cycle.id, r.id, "manager_pick");
      const peerCandidates = empPicks.map((p) => p.peer_id);
      const peers = peerCandidates.length > 0 ? await getSubjectsByIds(peerCandidates) : [];
      return {
        subject: r,
        employeePicks: peers,
        managerPicks: manPicks.map((p) => p.peer_id),
      };
    }),
  );

  return (
    <div className="max-w-2xl space-y-6">
      <Link href="/performance-360" className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-text">
        <ArrowLeft size={14} /> กลับ
      </Link>

      <header>
        <h1 className="font-display text-2xl font-medium tracking-tight mb-1">
          Manager Curation
        </h1>
        <p className="text-text-secondary text-sm">
          คัด peer จาก 5 → 3 คนให้แต่ละลูกน้อง · {cycle.name}
        </p>
      </header>

      <div className="space-y-6">
        {reportData.map(({ subject, employeePicks, managerPicks }) => (
          <CurateClient
            key={subject.id}
            cycleId={cycle.id}
            subject={{ id: subject.id, name: subject.name, job_title: subject.job_title }}
            employeePicks={employeePicks.map((p) => ({ id: p.id, name: p.name, job_title: p.job_title }))}
            initialManagerPicks={managerPicks}
            curatorId={employeeId}
            targetCount={3}
          />
        ))}
      </div>
    </div>
  );
}
