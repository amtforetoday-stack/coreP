import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, FileText, FlaskConical, ListChecks, XCircle } from "lucide-react";
import { clickupStatus } from "@/lib/clickup";
import { getSql } from "@/lib/pg";
import { aiReviewConfigured } from "@/lib/ai-review";
import { isRealAdmin } from "@/lib/review-360";
import { ReviewShell } from "@/components/reviews/shell";
import { AdminCyclesPanel, type AdminCycle } from "@/components/reviews/admin-cycles-panel";
import { AdminCollaborationPanel, type CollaborationSummary } from "@/components/reviews/collaboration-panel";

export const metadata = { title: "จัดการรอบประเมิน · Performance 360" };
export const dynamic = "force-dynamic";

/** Admin home for Performance 360: cycles + phases, collaboration data for auto-match, JD link. */
export default async function ReviewAdminPage() {
  if (!(await isRealAdmin())) redirect("/");
  const sql = getSql();
  const [cu, cycles, [collab]] = await Promise.all([
    clickupStatus(),
    sql<AdminCycle[]>`
      SELECT c.id::text, c.name, c.start_date::text, c.end_date::text, c.status::text, c.phase::text,
             c.probation_cutoff_date::text, c.notes, c.is_test,
             (SELECT count(*)::int FROM employees e WHERE e.active = 1 AND public.is_employee_eligible_for_cycle(e.id, c.id)) AS eligible,
             (SELECT count(DISTINCT subject_id)::int FROM peer_selections s WHERE s.cycle_id = c.id AND s.source = 'employee_pick') AS pickers,
             (SELECT count(DISTINCT subject_id)::int FROM peer_selections s WHERE s.cycle_id = c.id AND s.source = 'manager_pick') AS curated,
             (SELECT count(*)::int FROM review_assignments a WHERE a.cycle_id = c.id) AS assignments,
             (SELECT count(*)::int FROM review_assignments a WHERE a.cycle_id = c.id AND a.submitted_at IS NOT NULL) AS submitted,
             (SELECT count(*)::int FROM review_summaries r WHERE r.cycle_id = c.id) AS summaries
      FROM review_cycles c
      ORDER BY c.start_date DESC, c.created_at DESC`,
    sql<CollaborationSummary[]>`
      SELECT (SELECT count(*)::int FROM collaboration_pairs) AS "pairCount",
             (SELECT count(*)::int FROM employees e WHERE e.active = 1 AND EXISTS (
                SELECT 1 FROM collaboration_pairs p WHERE p.person_id = e.id OR p.collaborator_id = e.id)) AS "coveredCount",
             (SELECT count(*)::int FROM employees WHERE active = 1) AS "totalPeople"`,
  ]);

  return (
    <ReviewShell title="จัดการรอบประเมิน 360" subtitle="สร้างรอบ · เลื่อนขั้น · ปิดรอบ · ข้อมูลจับคู่ peer อัตโนมัติ · JD" back={{ href: "/performance-360", label: "กลับไป Performance 360" }} wide>
      <Link href="/performance-360/demo" className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 transition-colors hover:border-amber-400">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-800">
          <FlaskConical size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold">Demo จำลองรอบประเมิน (Pangpond)</span>
          <span className="block text-xs text-text-secondary">เดินทุกขั้นตอนด้วยข้อมูลจำลอง — ไม่บันทึกอะไรลงระบบ</span>
        </span>
      </Link>
      <Link href="/performance-360/admin/questions" className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-4 transition-colors hover:border-primary/40">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
          <ListChecks size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold">คำถามและสเกล</span>
          <span className="block text-xs text-text-secondary">ตรวจและแก้คำถาม คำอธิบายคะแนน และทีม/ระดับของแต่ละคน</span>
        </span>
      </Link>
      {cu.ok ? (
        <div className="flex items-start gap-3 rounded-2xl border border-green-200 bg-green-50 p-4 text-xs text-green-900">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-green-700" />
          <div>
            <p className="text-sm font-bold">เชื่อม ClickUp แล้ว — Bot ใช้เลือก peer ได้</p>
            {cu.workspaces.map((w) => (
              <p key={w.name}>
                Workspace <strong>{w.name}</strong> · สมาชิก {w.members} คน · email ตรงกับ Core P {w.matched} จาก {cu.corePActive} คน
              </p>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
          <XCircle size={18} className="mt-0.5 shrink-0 text-red-700" />
          <div>
            <p className="text-sm font-bold">ยังเชื่อม ClickUp ไม่ได้ — Bot จะหา peer ให้ไม่ได้ หัวหน้าต้องเลือกเองทั้งหมด</p>
            <p>{cu.error}</p>
          </div>
        </div>
      )}
      <AdminCyclesPanel cycles={cycles} aiEnabled={aiReviewConfigured()} />
      <AdminCollaborationPanel summary={collab} />
      <Link href="/performance-360/admin/jd" className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-4 transition-colors hover:border-primary/60">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
          <FileText size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold">Job Descriptions</span>
          <span className="block text-xs text-text-secondary">JD ต่อตำแหน่ง — ใช้เป็นบริบทให้ AI ตรวจคอมเมนต์ของผู้ประเมิน</span>
        </span>
      </Link>
    </ReviewShell>
  );
}
