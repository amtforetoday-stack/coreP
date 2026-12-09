"use client";

import { useTransition, useState } from "react";
import Link from "next/link";
import { BarChart3, CalendarClock, CheckCircle2, ClipboardCheck, PieChart, RefreshCw, RotateCcw, Sparkles, Trash2, Wand2 } from "lucide-react";
import {
  createReviewCycle,
  deleteReviewCycle,
  recomputeCycleSummaries,
  rerunPeerBot,
  rewindCyclePhase,
} from "@/app/performance-360/actions";
import { EarlyReviewersPanel, type EarlyRow } from "./early-reviewers-panel";
import { PHASE_LABEL_TH, type ReviewCyclePhase, type ReviewCycleStatus } from "@/lib/review-constants";
import { AiBackfillButton } from "./ai-backfill-button";
import { CycleSteps, ScheduleFields, type CycleSchedule } from "./cycle-steps";
import type { StepState } from "@/lib/review-steps";

export type AdminCycle = {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  status: ReviewCycleStatus;
  phase: ReviewCyclePhase | null;
  probation_cutoff_date: string | null;
  notes: string | null;
  is_test: boolean;
  eligible: number;
  pickers: number;
  curated: number;
  assignments: number;
  submitted: number;
  summaries: number;
  calibrated_at: string | null;
  steps: StepState[];
} & CycleSchedule;

type Action = (fd: FormData) => Promise<void>;

const CONFIRM: Partial<Record<string, string>> = {
  rerun: "ให้ระบบเลือกใหม่? จะดึง ClickUp ใหม่และเลือกเพื่อนร่วมงานใหม่ให้ทุกคนที่หัวหน้ายังไม่คอนเฟิร์ม (ที่คอนเฟิร์มแล้วไม่เปลี่ยน)",
  delete: "ลบรอบนี้? ข้อมูลทั้งหมดของรอบนี้จะหายไป",
};

export function AdminCyclesPanel({
  cycles,
  aiEnabled,
  mailConnected,
  early = null,
}: {
  cycles: AdminCycle[];
  aiEnabled: boolean;
  mailConnected: boolean;
  early?: { cycleId: string; rows: EarlyRow[] } | null;
}) {
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(fd: FormData, action: Action, confirmKey?: string, done = "อัปเดตแล้ว") {
    const text = confirmKey ? CONFIRM[confirmKey] : undefined;
    if (text && !window.confirm(text)) return;
    startTransition(async () => {
      try {
        setErr(null);
        setMsg(null);
        await action(fd);
        setMsg(done);
      } catch (e) {
        setErr(e instanceof Error ? e.message : "ไม่สำเร็จ");
      }
    });
  }

  const active = cycles.filter((c) => c.status === "active" && !c.is_test);
  const drafts = cycles.filter((c) => c.status === "draft" && !c.is_test);
  const closed = cycles.filter((c) => c.status === "closed" && !c.is_test);
  const legacyTest = cycles.filter((c) => c.is_test);

  const section = (title: string, list: AdminCycle[]) =>
    list.length === 0 ? null : (
      <div className="space-y-2">
        <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-secondary">{title}</h3>
        <ul className="space-y-2">
          {list.map((c) => (
            <CycleRow key={c.id} cycle={c} pending={pending} run={run} aiEnabled={aiEnabled} mailConnected={mailConnected} early={early?.cycleId === c.id ? early.rows : []} />
          ))}
        </ul>
      </div>
    );

  return (
    <div className="space-y-5 rounded-2xl border border-border bg-surface p-6">
      <div className="flex items-center gap-2">
        <CalendarClock size={18} className="text-primary" />
        <h2 className="text-lg font-bold">รอบการประเมิน (Review cycles)</h2>
      </div>
      <p className="text-xs leading-relaxed text-text-secondary">
        HR ตั้งวันที่ของแต่ละขั้นตอนตอนสร้างรอบ แล้ว<strong>กดส่งเองทีละขั้น</strong>เมื่อถึงวัน — กดแล้วระบบทำงานของขั้นนั้นและส่งอีเมลถึงทุกคนที่เกี่ยวข้องทันที (ลิงก์ + สิ่งที่ต้องทำ + กำหนดส่ง):{" "}
        <strong>ประกาศรอบ</strong> (ทุกคนเช็คสิทธิ์) → <strong>หัวหน้าคอนเฟิร์มคน</strong> (ระบบเลือกเพื่อนร่วมงานคนละ 3 จาก ClickUp · คนหนึ่งประเมินเพื่อนไม่เกิน 4) →{" "}
        <strong>เริ่มประเมิน</strong> → <strong>ปิดรับ + Calibration</strong> (HR + C-Level) → <strong>ประกาศผล</strong> (อัปเดต HR.foretoday.asia).
        คะแนน: หัวหน้า 60% · ลูกน้อง+เพื่อน 30% · ตัวเอง 10% · ทุกคนที่ผ่านทดลองงานภายในวันตัดเข้าร่วมอัตโนมัติ.
      </p>

      <form action={(fd) => run(fd, createReviewCycle, undefined, "สร้างรอบ draft แล้ว")} className="space-y-3 rounded-xl border border-border bg-background p-4">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-secondary">สร้างรอบใหม่</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="ชื่อรอบ *">
            <input name="name" required placeholder="H1/2027 · Performance 360" className={INPUT} />
          </Field>
          <Field label="วันตัดผ่านทดลองงาน *" hint="เฉพาะคนที่ผ่านทดลองงาน (วันเริ่มงาน + 119 วัน) ภายในวันนี้">
            <input name="probation_cutoff_date" type="date" required className={INPUT} />
          </Field>
          <Field label="ช่วงผลงานที่ประเมิน — เริ่ม *">
            <input name="start_date" type="date" required className={INPUT} />
          </Field>
          <Field label="ช่วงผลงานที่ประเมิน — สิ้นสุด *">
            <input name="end_date" type="date" required className={INPUT} />
          </Field>
        </div>
        <p className="pt-1 text-[11px] font-bold uppercase tracking-[0.14em] text-text-secondary">วันที่ของแต่ละขั้นตอน (ใช้เป็นกำหนดการและกำหนดส่งในอีเมล — HR กดส่งเองเมื่อถึงวัน)</p>
        <ScheduleFields />
        <Field label="หมายเหตุ">
          <textarea name="notes" rows={2} className={INPUT} />
        </Field>
        <div className="flex justify-end">
          <button type="submit" disabled={pending} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50">
            <CheckCircle2 size={13} /> สร้าง draft
          </button>
        </div>
      </form>

      {msg && <p className="rounded-lg border border-green-100 bg-green-50 px-3 py-2 text-sm font-medium text-green-700">{msg}</p>}
      {err && <p className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm font-medium text-red-600">{err}</p>}

      {section("รอบที่เปิดอยู่", active)}
      {section(`Draft (${drafts.length})`, drafts)}
      {section(`ปิดแล้ว (${closed.length})`, closed)}
      {section("รอบทดสอบเดิม (ไม่แสดงให้พนักงานเห็น — ลบได้)", legacyTest)}
      {cycles.length === 0 && <p className="py-6 text-center text-sm text-text-secondary">ยังไม่มีรอบ — สร้างรอบแรกด้านบน</p>}
    </div>
  );
}

const INPUT = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.14em] text-text-secondary">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[10px] text-text-secondary">{hint}</span>}
    </label>
  );
}

function CycleRow({
  cycle,
  pending,
  run,
  aiEnabled,
  mailConnected,
  early,
}: {
  cycle: AdminCycle;
  pending: boolean;
  run: (fd: FormData, action: Action, confirmKey?: string, done?: string) => void;
  aiEnabled: boolean;
  mailConnected: boolean;
  early: EarlyRow[];
}) {
  const isActive = cycle.status === "active";
  const isDraft = cycle.status === "draft";
  const isClosed = cycle.status === "closed";
  const form = (action: Action, label: React.ReactNode, cls: string, confirmKey?: string, title?: string) => (
    <form action={(fd) => run(fd, action, confirmKey)}>
      <input type="hidden" name="id" value={cycle.id} />
      <button type="submit" disabled={pending} title={title} className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold disabled:opacity-50 ${cls}`}>
        {label}
      </button>
    </form>
  );

  return (
    <li className="overflow-hidden rounded-xl border border-border bg-background">
      <div className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-bold">{cycle.name}</p>
            <StatusBadge status={cycle.status} />
            {isActive && cycle.phase && (
              <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-primary">{PHASE_LABEL_TH[cycle.phase]}</span>
            )}
            {cycle.is_test && <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">ทดสอบ</span>}
          </div>
          <p className="truncate text-[11px] text-text-secondary">
            {cycle.start_date} → {cycle.end_date}
            {cycle.probation_cutoff_date && <> · ผ่านทดลองงานภายใน {cycle.probation_cutoff_date}</>}
          </p>
          <p className="text-[11px] text-text-secondary">
            เข้าเกณฑ์ {cycle.eligible} คน · ระบบเลือกให้ {cycle.pickers} · หัวหน้าคอนเฟิร์มแล้ว {cycle.curated} · แบบประเมินส่งแล้ว {cycle.submitted}/{cycle.assignments}
            {isClosed && <> · สรุปคะแนน {cycle.summaries} คน</>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1 sm:justify-end">
          {isActive && cycle.phase === "peer_curate" && form(rerunPeerBot, <><Wand2 size={12} /> ให้ระบบเลือกใหม่</>, "text-blue-700 hover:bg-blue-50", "rerun", "ดึง ClickUp ใหม่ แล้วเลือกเพื่อนร่วมงานใหม่ให้คนที่หัวหน้ายังไม่คอนเฟิร์ม")}
          {isActive && cycle.phase === "in_review" && form(rewindCyclePhase, <RotateCcw size={12} />, "text-text-secondary hover:bg-primary/10", undefined, "ย้อนกลับหนึ่งขั้น (ถ้าเลื่อนเร็วไป)")}
          {isActive && cycle.phase === "in_review" && (
            <>
              <Link href="/performance-360/progress" className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-text-secondary hover:bg-primary/10">
                <ClipboardCheck size={12} /> ความคืบหน้า
              </Link>
              <Link href="/performance-360/preview" className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-text-secondary hover:bg-primary/10">
                <Sparkles size={12} /> คะแนนสด
              </Link>
            </>
          )}
          {isClosed && (
            <>
              <Link href={`/performance-360/overview/${cycle.id}`} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-primary hover:bg-primary/10">
                <PieChart size={12} /> ภาพรวมบริษัท
              </Link>
              <Link href={`/performance-360/summary/${cycle.id}`} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-primary hover:bg-primary/10">
                <BarChart3 size={12} /> รายคน
              </Link>
              {form(recomputeCycleSummaries, <RefreshCw size={12} />, "text-text-secondary hover:bg-primary/10", undefined, "คำนวณคะแนนสรุปใหม่")}
            </>
          )}
          {(isDraft || cycle.is_test) && form(deleteReviewCycle, <Trash2 size={12} />, "text-text-secondary hover:bg-red-50 hover:text-red-600", "delete", "ลบ")}
        </div>
      </div>
      {!cycle.is_test && (
        <CycleSteps
          cycleId={cycle.id}
          schedule={{ announce_on: cycle.announce_on, curate_on: cycle.curate_on, review_on: cycle.review_on, review_due: cycle.review_due, result_on: cycle.result_on }}
          steps={cycle.steps}
          calibrated={!!cycle.calibrated_at}
          closed={isClosed}
          mailConnected={mailConnected}
        />
      )}
      {!cycle.is_test && !isClosed && <EarlyReviewersPanel cycleId={cycle.id} rows={early} mailConnected={mailConnected} />}
      {isClosed && aiEnabled && (
        <div className="border-t border-border px-3 py-2">
          <AiBackfillButton cycleId={cycle.id} />
        </div>
      )}
    </li>
  );
}

function StatusBadge({ status }: { status: ReviewCycleStatus }) {
  const s = {
    draft: { label: "Draft", cls: "text-text-secondary bg-surface-muted" },
    active: { label: "เปิดอยู่", cls: "text-green-700 bg-green-50" },
    closed: { label: "ปิดแล้ว", cls: "text-slate-700 bg-slate-100" },
  }[status];
  return <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${s.cls}`}>{s.label}</span>;
}
