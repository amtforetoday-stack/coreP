import { Lightbulb, TrendingUp, Star, PenLine } from "lucide-react";
import type { Coach, Play } from "@/lib/coach";
import { scoreColor } from "@/components/perf-ui";

const LENS: Record<Play["lens"], { label: string; bg: string; fg: string }> = {
  HR: { label: "HR", bg: "#eef2ff", fg: "#4338ca" },
  Business: { label: "Business", bg: "#ecfdf5", fg: "#047857" },
  Marketing: { label: "Marketing", bg: "#fff4ec", fg: "#c2410c" },
  Performer: { label: "Performer", bg: "#f1f5f9", fg: "#334155" },
};

export function PlayList({ plays }: { plays: Play[] }) {
  return (
    <ul className="mt-2 space-y-1.5">
      {plays.map((p, i) => (
        <li key={i} className="flex items-start gap-2 text-sm leading-relaxed">
          <span className="mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold" style={{ background: LENS[p.lens].bg, color: LENS[p.lens].fg }}>{LENS[p.lens].label}</span>
          <span>{p.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** "How to lift your score" — computed from the person's own numbers (lib/coach.ts). */
export function CoachPanel({ coach }: { coach: Coach }) {
  const f = (v: number | null) => (v == null ? "—" : v.toFixed(1));
  return (
    <div className="ft-card mt-6 overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-4">
        <Lightbulb className="h-4 w-4 text-[#ff582d]" />
        <h2 className="font-medium">แนะนำการยกระดับคะแนน · Q{coach.quarter}</h2>
        <span className="text-xs text-muted">คำนวณจากตัวเลขของคุณเอง · มุมมอง HR · Business · Marketing · Performer</span>
      </div>
      <div className="space-y-5 p-5">
        {coach.potential != null && coach.quarterScore != null && coach.potential - coach.quarterScore >= 0.5 && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[#fff7f2] px-4 py-3 text-sm">
            <TrendingUp className="h-4 w-4 text-[#ff582d]" />
            <span>
              ถ้าทำตามแผนด้านล่างได้ คะแนน Q{coach.quarter} ขึ้นจาก <b style={{ color: scoreColor(coach.quarterScore) }}>{f(coach.quarterScore)}</b> เป็น <b style={{ color: scoreColor(coach.potential) }}>{f(coach.potential)}</b>
              {coach.yearPotential != null && <> · คะแนนทั้งปีประมาณ <b>{f(coach.yearPotential)}</b></>}
            </span>
          </div>
        )}

        {coach.blanks.length > 0 && (
          <div className="flex items-start gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <PenLine className="mt-0.5 h-4 w-4 shrink-0" />
            <span>ยังไม่ได้กรอก: {coach.blanks.join(" · ")} — เดือนที่ไม่กรอกนับเป็น 0 กรอกที่หน้า “บันทึก KPI” ได้ก่อนปิดไตรมาส (วันที่ 10 ของเดือนถัดไป)</span>
          </div>
        )}

        {coach.items.length === 0 ? (
          <p className="text-sm text-muted">ไตรมาสนี้ทุก KPI ใกล้ 100% แล้ว รักษามาตรฐานไว้ และช่วยเพื่อนในทีมที่ยังไม่ถึงเป้า</p>
        ) : (
          coach.items.map((it, i) => (
            <div key={it.topicId} className="rounded-xl border border-border p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium">
                  <span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#ff582d] text-[11px] text-white">{i + 1}</span>
                  {it.label}
                </p>
                {it.quarterGain >= 0.5 && <span className="text-xs font-medium text-emerald-700">+{it.quarterGain.toFixed(1)} คะแนนไตรมาส</span>}
              </div>
              <p className="mt-1 text-xs text-muted">{it.why}</p>
              {it.need && <p className="mt-1 text-sm font-medium">{it.need}</p>}
              <PlayList plays={it.plays} />
            </div>
          ))
        )}

        {coach.strengths.length > 0 && (
          <div className="flex items-start gap-2 text-sm text-emerald-800">
            <Star className="mt-0.5 h-4 w-4 shrink-0" />
            <span>จุดแข็ง: {coach.strengths.join(" · ")} — รักษาไว้ และแบ่งวิธีทำงานให้เพื่อนในทีม</span>
          </div>
        )}

        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted">นิสัยที่ช่วยทุก KPI</p>
          <PlayList plays={coach.habits} />
        </div>
      </div>
    </div>
  );
}
