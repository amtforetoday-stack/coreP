import Link from "next/link";
import { Lightbulb, TrendingUp, Star, PenLine, Zap, CalendarDays, HandHelping, Target } from "lucide-react";
import type { Coach, Play, When } from "@/lib/coach";
import { scoreColor } from "@/components/perf-ui";

const LENS: Record<Play["lens"], { bg: string; fg: string }> = {
  HR: { bg: "#eef2ff", fg: "#4338ca" },
  Business: { bg: "#ecfdf5", fg: "#047857" },
  Marketing: { bg: "#fff4ec", fg: "#c2410c" },
  Performer: { bg: "#f1f5f9", fg: "#334155" },
};

const WHEN: Record<When, { title: string; hint: string; icon: typeof Zap; color: string; bg: string }> = {
  now: { title: "ทำได้ทันที", hint: "วันนี้–สัปดาห์นี้ ทำเองได้เลย", icon: Zap, color: "#c2410c", bg: "#fff7f2" },
  month: { title: "ทำให้เสร็จในเดือนนี้", hint: "ก่อนปิดเดือน", icon: CalendarDays, color: "#1d4ed8", bg: "#f3f7ff" },
  ask: { title: "ขอความช่วยเหลือจากหัวหน้า", hint: "ต้องอนุมัติ หรือต้องให้หัวหน้าช่วยคุย", icon: HandHelping, color: "#047857", bg: "#f1fbf6" },
};

type Action = Play & { kpi?: string | null };

/** Three columns: now · this month · ask the manager. */
export function PlanColumns({ plan }: { plan: Record<When, Action[]> }) {
  return (
    <div className="grid gap-3 lg:grid-cols-3">
      {(Object.keys(WHEN) as When[]).map((w) => {
        const W = WHEN[w];
        const Icon = W.icon;
        return (
          <div key={w} className="rounded-xl p-4" style={{ background: W.bg }}>
            <div className="flex items-center gap-2">
              <Icon className="h-4 w-4" style={{ color: W.color }} />
              <p className="font-medium" style={{ color: W.color }}>{W.title}</p>
            </div>
            <p className="mt-0.5 text-[11px] text-muted">{W.hint}</p>
            {plan[w].length === 0 ? (
              <p className="mt-3 text-sm text-muted">—</p>
            ) : (
              <ol className="mt-3 space-y-3">
                {plan[w].map((p, i) => (
                  <li key={i} className="flex gap-2 text-sm leading-relaxed">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-semibold" style={{ color: W.color }}>{i + 1}</span>
                    <div>
                      <p>{p.text}</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {p.kpi && <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-700">{p.kpi}</span>}
                        <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold" style={{ background: LENS[p.lens].bg, color: LENS[p.lens].fg }}>{p.lens}</span>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** "How to lift your score" — computed from the person's own numbers (lib/coach.ts). */
export function CoachPanel({ coach, compact = false }: { coach: Coach; compact?: boolean }) {
  const f = (v: number | null) => (v == null ? "—" : v.toFixed(1));
  const lift = coach.potential != null && coach.quarterScore != null ? coach.potential - coach.quarterScore : 0;
  return (
    <div className="ft-card mt-6 overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-4">
        <Lightbulb className="h-4 w-4 text-[#ff582d]" />
        <h2 className="font-medium">แผนยกระดับคะแนน · Q{coach.quarter}</h2>
        <span className="text-xs text-muted">จากตัวเลขของคุณเอง · มุมมอง HR · Business · Marketing · Performer</span>
        {compact && <Link href="/core-performance" className="ml-auto text-xs text-[#c85200] hover:underline">ดูตัวเลขราย KPI →</Link>}
      </div>

      <div className="space-y-6 p-5">
        {/* 1. Where you stand */}
        {lift >= 0.5 && (
          <div className="ft-hero flex flex-wrap items-center gap-3 rounded-xl px-5 py-4 text-sm text-[#0f172a]">
            <TrendingUp className="h-5 w-5 text-[#ff582d]" />
            <span>
              Q{coach.quarter} ตอนนี้ <b className="text-lg" style={{ color: scoreColor(coach.quarterScore!) }}>{f(coach.quarterScore)}</b>
              {" "}→ ถ้าทำตามแผน <b className="text-lg" style={{ color: scoreColor(coach.potential!) }}>{f(coach.potential)}</b>
              <span className="ml-1 font-medium text-emerald-600">(+{lift.toFixed(1)})</span>
              {coach.yearPotential != null && <span className="ml-2 text-muted">· ทั้งปีประมาณ {f(coach.yearPotential)}</span>}
            </span>
          </div>
        )}

        {coach.blanks.length > 0 && (
          <div className="flex items-start gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <PenLine className="mt-0.5 h-4 w-4 shrink-0" />
            <span><b>ยังไม่ได้กรอก:</b> {coach.blanks.join(" · ")} — เดือนที่ไม่กรอกนับเป็น 0 กรอกที่หน้า “บันทึก KPI” ได้ก่อนปิดไตรมาส (วันที่ 10 ของเดือนถัดไป)</span>
          </div>
        )}

        {/* 2. Focus */}
        <section>
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted"><Target className="h-3.5 w-3.5" /> โฟกัส KPI ไหนก่อน</p>
          {coach.items.length === 0 ? (
            <p className="text-sm text-muted">ไตรมาสนี้ทุก KPI ใกล้ 100% แล้ว รักษามาตรฐานไว้ และช่วยเพื่อนในทีมที่ยังไม่ถึงเป้า</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-3">
              {coach.items.map((it, i) => (
                <div key={it.topicId} className="rounded-xl border border-border p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium"><span className="mr-1.5 text-[#ff582d]">{i + 1}.</span>{it.label}</p>
                    {it.pctNow != null && <span className="shrink-0 text-sm font-semibold" style={{ color: scoreColor(it.pctNow) }}>{Math.round(it.pctNow)}%</span>}
                  </div>
                  <p className="mt-1 text-xs text-muted">{it.why}</p>
                  {it.need && <p className="mt-2 text-sm font-medium">🎯 {it.need}</p>}
                  {it.quarterGain >= 0.5 && <p className="mt-2 text-xs font-medium text-emerald-700">ทำได้ = +{it.quarterGain.toFixed(1)} คะแนนไตรมาส</p>}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 3. Action plan */}
        <section>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">แผนลงมือ</p>
          <PlanColumns plan={coach.plan} />
        </section>

        {coach.strengths.length > 0 && (
          <div className="flex items-start gap-2 text-sm text-emerald-800">
            <Star className="mt-0.5 h-4 w-4 shrink-0" />
            <span><b>จุดแข็ง:</b> {coach.strengths.join(" · ")} — รักษาไว้ และแบ่งวิธีทำงานให้เพื่อนในทีม</span>
          </div>
        )}
      </div>
    </div>
  );
}
