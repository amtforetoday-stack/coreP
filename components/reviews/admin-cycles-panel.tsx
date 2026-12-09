"use client";

import { useTransition, useState } from "react";
import Link from "next/link";
import { ArrowRight, BarChart3, Bot, CalendarClock, CheckCircle2, ClipboardCheck, Lock, PlayCircle, RefreshCw, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import {
  activateReviewCycle,
  advanceCyclePhase,
  closeReviewCycle,
  createReviewCycle,
  deleteReviewCycle,
  recomputeCycleSummaries,
  rerunPeerBot,
  rewindCyclePhase,
} from "@/app/performance-360/actions";
import { PHASE_LABEL_TH, type ReviewCyclePhase, type ReviewCycleStatus } from "@/lib/review-constants";
import { AiBackfillButton } from "./ai-backfill-button";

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
};

type Action = (fd: FormData) => Promise<void>;

const NEXT_HINT: Record<ReviewCyclePhase, string> = {
  peer_pick: "เลื่อนไปขั้นหัวหน้าคอนเฟิร์ม peer",
  peer_curate: "เลื่อนไปขั้นกำลังประเมิน — ระบบจะสร้างแบบประเมินให้ทุกคน",
  in_review: "",
};

const CONFIRM: Partial<Record<string, string>> = {
  activate: "เปิดรอบนี้? Bot จะดึงงานจาก ClickUp แล้วเลือก peer ให้ทุกคนที่ผ่านโปร จากนั้นหัวหน้าคอนเฟิร์ม",
  rerun: "รัน Bot ใหม่? จะดึง ClickUp ใหม่และเลือก peer ใหม่ให้ทุกคนที่หัวหน้ายังไม่คอนเฟิร์ม (ที่คอนเฟิร์มแล้วไม่เปลี่ยน)",
  advance_peer_curate: "เลื่อนไปขั้นกำลังประเมิน? ระบบจะสร้างแบบประเมิน (ตัวเอง / หัวหน้า / ลูกน้อง / peer) ให้ทุกคน",
  close: "ปิดรอบนี้? ระบบจะคำนวณคะแนนสรุป และจะแก้คำตอบไม่ได้อีก",
  delete: "ลบรอบนี้? ข้อมูลทั้งหมดของรอบนี้จะหายไป",
};

export function AdminCyclesPanel({ cycles, aiEnabled }: { cycles: AdminCycle[]; aiEnabled: boolean }) {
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
            <CycleRow key={c.id} cycle={c} pending={pending} run={run} aiEnabled={aiEnabled} />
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
        สร้างรอบเป็น <strong>draft</strong> → <strong>เปิดรอบ</strong> (ระบบเลือกเพื่อนร่วมงานคนละ 3 จาก ClickUp · คนหนึ่งประเมิน peer ไม่เกิน 4) →{" "}
        <strong>หัวหน้าคอนเฟิร์ม peer</strong> (เลือกเพิ่มถ้า Bot หาไม่ครบ) →{" "}
        <strong>กำลังประเมิน</strong> (ระบบสร้างแบบประเมินให้ทุกคน) → <strong>ปิดรอบ</strong> (คำนวณคะแนน: หัวหน้า 60% · ลูกน้อง+เพื่อน 30% · ตัวเอง 10%).
        ทุกคนที่ผ่านทดลองงานภายในวันตัดจะเข้าร่วมอัตโนมัติ.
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
          <Field label="วันเริ่ม *">
            <input name="start_date" type="date" required className={INPUT} />
          </Field>
          <Field label="วันสิ้นสุด *">
            <input name="end_date" type="date" required className={INPUT} />
          </Field>
        </div>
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
}: {
  cycle: AdminCycle;
  pending: boolean;
  run: (fd: FormData, action: Action, confirmKey?: string, done?: string) => void;
  aiEnabled: boolean;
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
          {isDraft && !cycle.is_test && form(activateReviewCycle, <><PlayCircle size={12} /> เปิดรอบ</>, "text-green-700 hover:bg-green-50", "activate")}
          {isActive && cycle.phase && cycle.phase !== "in_review" &&
            form(advanceCyclePhase, <><ArrowRight size={12} /> เลื่อนขั้น</>, "text-primary hover:bg-primary/10", cycle.phase === "peer_curate" ? "advance_peer_curate" : undefined, NEXT_HINT[cycle.phase])}
          {isActive && cycle.phase === "peer_curate" && form(rerunPeerBot, <><Bot size={12} /> รัน Bot ใหม่</>, "text-blue-700 hover:bg-blue-50", "rerun", "ดึง ClickUp ใหม่ แล้วเลือก peer ใหม่ให้คนที่ยังไม่คอนเฟิร์ม")}
          {isActive && cycle.phase === "in_review" && form(rewindCyclePhase, <RotateCcw size={12} />, "text-text-secondary hover:bg-primary/10", undefined, "ย้อนกลับหนึ่งขั้น (ถ้าเลื่อนเร็วไป)")}
          {isActive && cycle.phase === "in_review" && (
            <>
              <Link href="/performance-360/progress" className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-text-secondary hover:bg-primary/10">
                <ClipboardCheck size={12} /> ความคืบหน้า
              </Link>
              <Link href="/performance-360/preview" className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-text-secondary hover:bg-primary/10">
                <Sparkles size={12} /> คะแนนสด
              </Link>
              {form(closeReviewCycle, <><Lock size={12} /> ปิดรอบ</>, "text-orange-700 hover:bg-orange-50", "close")}
            </>
          )}
          {isClosed && (
            <>
              <Link href={`/performance-360/summary/${cycle.id}`} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-primary hover:bg-primary/10">
                <BarChart3 size={12} /> ผลสรุป
              </Link>
              {form(recomputeCycleSummaries, <RefreshCw size={12} />, "text-text-secondary hover:bg-primary/10", undefined, "คำนวณคะแนนสรุปใหม่")}
            </>
          )}
          {(isDraft || cycle.is_test) && form(deleteReviewCycle, <Trash2 size={12} />, "text-text-secondary hover:bg-red-50 hover:text-red-600", "delete", "ลบ")}
        </div>
      </div>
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
