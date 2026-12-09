"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { CalendarDays, CheckCircle2, Circle, Eye, Mail, Pencil, Play, Scale, Send, TriangleAlert, X } from "lucide-react";
import { previewStepMail, runCycleStepNow, saveCycleSchedule, sendTestStepMail } from "@/app/performance-360/actions";
import type { StepKey, StepState } from "@/lib/review-steps";

export type CycleSchedule = {
  announce_on: string | null;
  curate_on: string | null;
  review_on: string | null;
  review_due: string | null;
  result_on: string | null;
};

const TODO: Record<StepKey, string> = {
  announce: "อีเมลทุกคน: มีสิทธิ์รอบนี้ไหม + เช็คชื่อ/ตำแหน่ง/หัวหน้า",
  curate: "เปิดรอบ ระบบเลือกเพื่อนร่วมงานจาก ClickUp → อีเมลหัวหน้าให้คอนเฟิร์มคน",
  review: "สร้างแบบประเมิน → อีเมลทุกคนพร้อมรายชื่อที่ต้องประเมินและกำหนดส่ง",
  close: "ปิดรับแบบประเมิน คำนวณคะแนน → อีเมล HR + C-Level ให้ Calibration",
  result: "ต้องยืนยัน Calibration ก่อน → ส่งผลเข้า HR.foretoday.asia + อีเมลทุกคนให้ดูผล",
};

export const fmtDate = (d: string | null) =>
  d ? new Date(`${d}T00:00:00+07:00`).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit", timeZone: "Asia/Bangkok" }) : "—";

export function ScheduleFields({ value, lockedUpTo = -1 }: { value?: CycleSchedule; lockedUpTo?: number }) {
  const f = (name: keyof CycleSchedule, label: string, hint: string, i: number) => (
    <label className="block">
      <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.14em] text-text-secondary">
        {i + 1}. {label} *
      </span>
      <input
        name={name}
        type="date"
        required
        defaultValue={value?.[name] ?? ""}
        readOnly={i <= lockedUpTo}
        className={`w-full rounded-lg border border-border px-3 py-2 text-sm ${i <= lockedUpTo ? "bg-surface-muted text-text-secondary" : "bg-surface"}`}
      />
      <span className="mt-1 block text-[10px] text-text-secondary">{hint}</span>
    </label>
  );
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {f("announce_on", "ประกาศรอบ", "อีเมลทุกคนให้เช็คสิทธิ์", 0)}
      {f("curate_on", "หัวหน้าคอนเฟิร์มคน", "เปิดรอบ + อีเมลหัวหน้า", 1)}
      {f("review_on", "เริ่มประเมิน", "อีเมลแบบประเมินถึงทุกคน", 2)}
      {f("review_due", "วันสุดท้ายประเมิน", "วันถัดไปกดปิดรับ → Calibration", 3)}
      {f("result_on", "ประกาศผล", "ส่งผล + อัปเดต HR", 4)}
    </div>
  );
}

export function CycleSteps({
  cycleId,
  schedule,
  steps,
  calibrated,
  closed,
  mailConnected,
}: {
  cycleId: string;
  schedule: CycleSchedule;
  steps: StepState[];
  calibrated: boolean;
  closed: boolean;
  mailConnected: boolean;
}) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [preview, setPreview] = useState<{ key: StepKey; count: number; to: string | null; subject: string | null; html: string | null } | null>(null);
  const nextIdx = steps.findIndex((s) => !s.done);
  const lastDone = nextIdx < 0 ? steps.length - 1 : nextIdx - 1;
  const hasDates = !!schedule.announce_on;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });

  const act = (fn: () => Promise<void>) =>
    start(async () => {
      setErr(null);
      setMsg(null);
      try {
        await fn();
      } catch (e) {
        setErr(e instanceof Error ? e.message : "ไม่สำเร็จ");
      }
    });

  return (
    <div className="space-y-2 border-t border-border bg-surface px-3 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-text-secondary">
          <CalendarDays size={13} /> ขั้นตอน — HR กดส่งเองเมื่อถึงวัน
        </p>
        <div className="flex items-center gap-1">
          {closed && (
            <Link href={`/performance-360/calibration/${cycleId}`} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-primary hover:bg-primary/10">
              <Scale size={12} /> Calibration {calibrated ? "✓" : ""}
            </Link>
          )}
          {nextIdx >= 0 && (
            <button type="button" onClick={() => setEditing((v) => !v)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-text-secondary hover:bg-primary/10">
              {editing ? <X size={12} /> : <Pencil size={12} />} {editing ? "ยกเลิก" : hasDates ? "แก้วันที่" : "ตั้งวันที่"}
            </button>
          )}
        </div>
      </div>

      {editing && (
        <form
          action={(fd) =>
            act(async () => {
              await saveCycleSchedule(fd);
              setEditing(false);
              setMsg("บันทึกวันที่แล้ว");
            })
          }
          className="space-y-2 rounded-lg border border-border bg-background p-3"
        >
          <input type="hidden" name="id" value={cycleId} />
          <ScheduleFields value={schedule} lockedUpTo={lastDone} />
          <div className="flex justify-end">
            <button disabled={pending} className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">บันทึกวันที่</button>
          </div>
        </form>
      )}

      <ol className="space-y-1">
        {steps.map((s, i) => {
          const isNext = i === nextIdx;
          return (
            <li key={s.key} className={`rounded-lg border px-3 py-2 ${isNext ? "border-primary/40 bg-primary/5" : "border-transparent"}`}>
              <div className="flex flex-wrap items-center gap-2">
                {s.done ? <CheckCircle2 size={15} className="shrink-0 text-green-600" /> : <Circle size={15} className={`shrink-0 ${isNext ? "text-primary" : "text-text-secondary/50"}`} />}
                <span className="w-20 shrink-0 text-xs font-bold tabular-nums">{fmtDate(s.date)}</span>
                <span className="min-w-0 flex-1">
                  <span className="text-sm font-bold">{s.label}</span>
                  <span className="ml-2 text-[11px] text-text-secondary">→ {s.who}</span>
                  {isNext && s.date && s.date <= today && <span className="ml-2 rounded-full bg-green-100 px-1.5 py-0.5 text-[10px] font-bold text-green-800">ถึงวันแล้ว</span>}
                </span>
                {!s.done && (
                  <span className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => act(async () => setPreview({ key: s.key, ...(await previewStepMail(cycleId, s.key)) }))}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold text-text-secondary hover:bg-primary/10 disabled:opacity-50"
                    >
                      <Eye size={12} /> ดูอีเมล
                    </button>
                    {isNext && (
                      <button
                        type="button"
                        disabled={pending || !mailConnected}
                        title={mailConnected ? "ทำงานของขั้นนี้และส่งอีเมลถึงทุกคนที่เกี่ยวข้องทันที" : "เชื่อมอีเมลผู้ส่งก่อน"}
                        onClick={() =>
                          act(async () => {
                            const p = await previewStepMail(cycleId, s.key);
                            const early = s.date && s.date > today ? `\n\n⚠️ ยังไม่ถึงวันที่ประกาศไว้ (${fmtDate(s.date)})` : "";
                            if (!window.confirm(`ส่งขั้น “${s.label}”?\n\nระบบจะทำงานของขั้นนี้ และส่งอีเมลจริงถึง ${p.count} คน (${s.who}) ทันที — ยกเลิกไม่ได้${early}`)) return;
                            const fd = new FormData();
                            fd.set("id", cycleId);
                            fd.set("step", s.key);
                            await runCycleStepNow(fd);
                            setMsg(`ส่งขั้น “${s.label}” แล้ว (${p.count} คน)`);
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-md bg-green-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-green-700 disabled:opacity-40"
                      >
                        <Play size={12} /> ส่ง (ไปทุกคน)
                      </button>
                    )}
                  </span>
                )}
              </div>
              <p className="ml-[23px] text-[11px] text-text-secondary">
                {s.done
                  ? s.doneAt
                    ? `ทำแล้ว ${new Date(s.doneAt).toLocaleString("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" })} · ส่งอีเมล ${s.emailed} คน${s.failed ? ` · ไม่ถึง ${s.failed}` : ""}${s.note ? ` · ${s.note}` : ""}`
                    : "ผ่านขั้นนี้แล้ว (ก่อนมีระบบส่งอีเมล)"
                  : TODO[s.key]}
              </p>
              {s.error && (
                <p className="ml-[23px] mt-1 inline-flex items-start gap-1 text-[11px] font-medium text-red-600">
                  <TriangleAlert size={12} className="mt-0.5 shrink-0" /> ยังทำไม่ได้: {s.error}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      {!hasDates && <p className="text-[11px] text-amber-700">รอบนี้ยังไม่มีวันที่ — ตั้งวันที่ก่อน เพราะอีเมลใช้บอกกำหนดส่ง</p>}
      {msg && <p className="rounded-lg bg-green-50 px-3 py-1.5 text-xs font-medium text-green-700">{msg}</p>}
      {err && <p className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600">{err}</p>}

      {preview && (
        <div className="space-y-2 rounded-lg border border-border bg-background p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs">
              <Mail size={12} className="mr-1 inline" />
              <strong>{preview.count} คน</strong> จะได้อีเมลนี้ · ตัวอย่างของ {preview.to ?? "—"}
            </p>
            <span className="flex items-center gap-1">
              {preview.html && mailConnected && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    act(async () => {
                      const r = await sendTestStepMail(cycleId, preview.key);
                      if (!r.ok) throw new Error(r.error);
                      setMsg("ส่งอีเมลทดสอบเข้าอีเมลของคุณแล้ว");
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold text-primary hover:bg-primary/10 disabled:opacity-50"
                >
                  <Send size={12} /> ส่งทดสอบถึงฉัน
                </button>
              )}
              <button type="button" onClick={() => setPreview(null)} className="rounded-md p-1 text-text-secondary hover:bg-primary/10">
                <X size={13} />
              </button>
            </span>
          </div>
          {preview.html ? (
            <>
              <p className="text-xs font-bold">{preview.subject}</p>
              <iframe title="ตัวอย่างอีเมล" srcDoc={preview.html} sandbox="" className="h-[520px] w-full rounded-lg border border-border bg-white" />
            </>
          ) : (
            <p className="text-xs text-text-secondary">ยังไม่มีผู้รับในขั้นนี้ — ข้อมูลจะพร้อมเมื่อถึงขั้นนี้ (เช่น แบบประเมินถูกสร้างตอนเริ่มประเมิน)</p>
          )}
        </div>
      )}
    </div>
  );
}
