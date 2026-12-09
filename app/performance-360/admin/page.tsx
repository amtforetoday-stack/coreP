import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, FileText, FlaskConical, ListChecks, Mail, XCircle } from "lucide-react";
import { clickupStatus } from "@/lib/clickup";
import { getSql } from "@/lib/pg";
import { aiReviewConfigured } from "@/lib/ai-review";
import { isRealAdmin } from "@/lib/review-360";
import { ReviewShell } from "@/components/reviews/shell";
import { AdminCyclesPanel, type AdminCycle } from "@/components/reviews/admin-cycles-panel";
import { AdminCollaborationPanel, type CollaborationSummary } from "@/components/reviews/collaboration-panel";
import { mailStatus } from "@/lib/mailer";
import { syncHireDatesFromHr } from "@/lib/hire-date-sync";
import { earlyPlan, leavers } from "@/lib/review-early";
import { PEER_REVIEW_MAX } from "@/lib/review-constants";
import { EarlyReviewersPanel, type EarlyRow } from "@/components/reviews/early-reviewers-panel";
import { stepStates, type ScheduleCycle } from "@/lib/review-steps";

export const metadata = { title: "จัดการรอบประเมิน · Performance 360" };
export const dynamic = "force-dynamic";

/** Admin home for Performance 360: cycles + phases, collaboration data for auto-match, JD link. */
const MAIL_FLASH: Record<string, { ok: boolean; text: string }> = {
  connected: { ok: true, text: "เชื่อมอีเมลผู้ส่งแล้ว" },
  cancelled: { ok: false, text: "ยกเลิกการเชื่อมอีเมล" },
  forbidden: { ok: false, text: "เชื่อมไม่ได้ — ต้องเป็น admin และใช้อีเมล @foretoday.asia" },
  token_failed: { ok: false, text: "Google ไม่ส่งสิทธิ์กลับมา ลองใหม่อีกครั้ง" },
  scope_missing: { ok: false, text: "ยังไม่ได้ติ๊กอนุญาตให้ส่งอีเมล ลองใหม่แล้วติ๊กช่อง “ส่งอีเมลในนามคุณ”" },
};

export default async function ReviewAdminPage(props: { searchParams: Promise<{ mail?: string }> }) {
  if (!(await isRealAdmin())) redirect("/");
  const flash = MAIL_FLASH[(await props.searchParams).mail ?? ""];
  await syncHireDatesFromHr(); // HR is the source of people data: managers, C-Level, interns, leavers, probation, e-mails
  const sql = getSql();
  const [cu, mail, rawCycles, [collab]] = await Promise.all([
    clickupStatus(),
    mailStatus(),
    sql<(Omit<AdminCycle, "steps"> & ScheduleCycle)[]>`
      SELECT c.id::text, c.name, c.start_date::text, c.end_date::text, c.status::text, c.phase::text,
             c.probation_cutoff_date::text, c.notes, c.is_test,
             c.announce_on::text, c.curate_on::text, c.review_on::text, c.review_due::text, c.result_on::text,
             c.calibrated_at::text, c.calibrated_by, c.results_released_at::text, c.hr_synced_at::text,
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
  const cycles: AdminCycle[] = await Promise.all(rawCycles.map(async (c) => ({ ...c, steps: await stepStates(c) })));

  // People leaving before the results of the current real round.
  const live = rawCycles.find((c) => !c.is_test && c.status !== "closed");
  let early: { rows: EarlyRow[]; pool: { id: number; name: string }[] } | null = null;
  if (live) {
    const ls = await leavers(live.id);
    if (ls.length) {
      const pool = await sql<{ id: number; name: string }[]>`
        SELECT id::int, name FROM employees WHERE public.is_employee_eligible_for_cycle(id, ${live.id}::uuid) ORDER BY name`;
      const nameOf = new Map(pool.map((p) => [p.id, p.name]));
      const rows: EarlyRow[] = [];
      for (const l of ls) {
        const plan = await earlyPlan(live.id, l.id);
        const current = l.opened
          ? (await sql<{ s: number }[]>`SELECT subject_id::int AS s FROM review_assignments WHERE cycle_id = ${live.id} AND reviewer_id = ${l.id} AND review_type = 'peer'`).map((r) => r.s)
          : plan.peers;
        const named = (ids: number[]) => ids.map((id) => ({ id, name: nameOf.get(id) ?? String(id) }));
        rows.push({ id: l.id, name: l.name, leaving_on: l.leaving_on, opened: l.opened, done: l.done, total: l.total, upward: named(plan.upward), downward: named(plan.downward), peers: current });
      }
      early = { rows, pool };
    }
  }

  return (
    <ReviewShell title="จัดการรอบประเมิน 360" subtitle="สร้างรอบ · วันที่แต่ละขั้น + อีเมล · Calibration · ภาพรวมบริษัท · JD" wide>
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
            <p className="text-sm font-bold">เชื่อม ClickUp แล้ว — ระบบใช้เลือกเพื่อนร่วมงานได้</p>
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
            <p className="text-sm font-bold">ยังเชื่อม ClickUp ไม่ได้ — ระบบจะหาเพื่อนร่วมงานให้ไม่ได้ หัวหน้าต้องเลือกเองทั้งหมด</p>
            <p>{cu.error}</p>
          </div>
        </div>
      )}
      {flash && (
        <p className={`rounded-lg border px-3 py-2 text-sm font-medium ${flash.ok ? "border-green-100 bg-green-50 text-green-700" : "border-red-100 bg-red-50 text-red-600"}`}>{flash.text}</p>
      )}
      <div className={`flex flex-wrap items-center gap-3 rounded-2xl border p-4 text-xs ${mail.connected ? "border-green-200 bg-green-50 text-green-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
        <Mail size={18} className="shrink-0" />
        <div className="min-w-0 flex-1">
          {mail.connected ? (
            <p className="text-sm font-bold">อีเมลแจ้งเตือนส่งจาก {mail.sender}</p>
          ) : (
            <>
              <p className="text-sm font-bold">ยังไม่ได้เชื่อมอีเมลผู้ส่ง — ยังกดส่งขั้นตอนไม่ได้</p>
              <p>เข้าสู่ระบบด้วยกล่องอีเมลที่ต้องการใช้ส่ง (แนะนำอีเมล HR) แล้วอนุญาต “ส่งอีเมลในนามคุณ” — ระบบส่งได้อย่างเดียว อ่านอีเมลไม่ได้</p>
            </>
          )}
        </div>
        <a href="/api/mail/connect" className="rounded-lg border border-current/20 bg-white px-3 py-1.5 font-bold hover:opacity-80">
          {mail.connected ? "เปลี่ยนอีเมลผู้ส่ง" : "เชื่อมอีเมลผู้ส่ง"}
        </a>
      </div>
      {live && early && (
        <EarlyReviewersPanel cycleId={live.id} cycleName={live.name} rows={early.rows} pool={early.pool} max={PEER_REVIEW_MAX} mailConnected={mail.connected} />
      )}
      <AdminCyclesPanel cycles={cycles} aiEnabled={aiReviewConfigured()} mailConnected={mail.connected} />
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
