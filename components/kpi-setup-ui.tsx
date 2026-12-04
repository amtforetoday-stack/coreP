"use client";

import { useState, useTransition } from "react";
import { Check, Lock, LockOpen, Pencil, Plus, Save, Send, Trash2, Undo2, X } from "lucide-react";
import { deleteSetupAction, recalcQuarterAction, saveSetupAction, setupStatusAction } from "@/lib/kpi-setup-actions";
import type { SetupAction } from "@/lib/kpi-setup-rules";
import { KPI_QUESTIONS } from "@/lib/kpi-questions";

export type TopicOption = { id: string; name: string; measure: string; formula: string; source: string };
export type SetupDraft = {
  id?: number; team_id: string; topic: string | null; name: string; measure: string; formula: string;
  /** goal this quarter: per month for monthly KPI, per quarter otherwise ("" = use each person's own goal) */
  target: string;
  scoring_kind: "ratio" | "steps";
  /** "3000=100, 4000=50, 5000=0" */
  steps: string;
};

const field = "ft-focus w-full rounded-lg border border-border bg-white px-3 py-2 text-sm";

function Msg({ r }: { r: { ok: boolean; text: string } | null }) {
  if (!r) return null;
  return <p className={`text-sm ${r.ok ? "text-emerald-700" : "text-rose-700"}`}>{r.text}</p>;
}

/** Add / edit one KPI. Picking an existing topic fills name, measurement and formula (formula is then fixed). */
export function SetupForm({ year, quarter, teams, topics, initial, onDone }: {
  year: number;
  quarter: number;
  teams: { id: string; name: string }[];
  topics: TopicOption[];
  initial?: SetupDraft;
  onDone?: () => void;
}) {
  const blank: SetupDraft = { team_id: teams[0]?.id ?? "", topic: null, name: "", measure: "", formula: "", target: "", scoring_kind: "ratio", steps: "" };
  const [d, setD] = useState<SetupDraft>(initial ?? blank);
  const [r, setR] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const linked = topics.find((t) => t.id === d.topic);

  function pickTopic(id: string) {
    const t = topics.find((x) => x.id === id);
    setD(t ? { ...d, topic: t.id, name: t.name, measure: t.measure, formula: t.formula } : { ...d, topic: null, formula: d.topic ? "" : d.formula });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const fd = new FormData();
    if (d.id) fd.set("id", String(d.id));
    fd.set("year", String(year));
    fd.set("quarter", String(quarter));
    fd.set("team_id", d.team_id);
    fd.set("topic", d.topic ?? "");
    fd.set("name", d.name);
    fd.set("measure", d.measure);
    fd.set("formula", d.formula);
    fd.set("target", d.target);
    fd.set("scoring_kind", d.scoring_kind);
    fd.set("steps", d.steps);
    start(async () => {
      const res = await saveSetupAction(fd);
      setR(res.ok ? { ok: true, text: res.message } : { ok: false, text: res.error });
      if (res.ok) {
        if (!d.id) setD({ ...blank, team_id: d.team_id });
        onDone?.();
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 md:grid-cols-3">
        <label className="text-xs text-muted">ทีม
          <select className={`${field} mt-1`} value={d.team_id} onChange={(e) => setD({ ...d, team_id: e.target.value })}>
            {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label className="text-xs text-muted">Quarter
          <input className={`${field} mt-1 bg-surface-muted`} value={`Q${quarter} / ${year}`} readOnly />
        </label>
        <label className="text-xs text-muted">หัวข้อ KPI
          <select className={`${field} mt-1`} value={d.topic ?? ""} onChange={(e) => pickTopic(e.target.value)}>
            <option value="">+ KPI ใหม่ (พิมพ์เอง · ยังไม่คิดคะแนนอัตโนมัติ)</option>
            {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
      </div>
      <label className="block text-xs text-muted">ชื่อ KPI
        <input className={`${field} mt-1`} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="เช่น Churn Rate" required maxLength={200} />
      </label>
      <label className="block text-xs text-muted">การวัด KPI <span className="text-muted/70">(หน่วย · ยิ่งมากหรือน้อยยิ่งดี · เป้า · วัดรายเดือนหรือไตรมาส)</span>
        <textarea className={`${field} mt-1`} rows={2} value={d.measure} onChange={(e) => setD({ ...d, measure: e.target.value })} required maxLength={1000} />
      </label>
      <label className="block text-xs text-muted">สูตรการคำนวณ {linked && <span className="text-muted/70">· มาจากระบบคำนวณคะแนน ({linked.source}) แก้ไม่ได้</span>}
        <textarea className={`${field} mt-1 ${linked ? "bg-surface-muted" : ""}`} rows={2} value={d.formula} readOnly={!!linked} onChange={(e) => setD({ ...d, formula: e.target.value })} required maxLength={2000} />
      </label>
      <div className="grid gap-3 md:grid-cols-3">
        <label className="text-xs text-muted">เป้าไตรมาสนี้ <span className="text-muted/70">(KPI รายเดือน = เป้าต่อเดือน · ว่าง = ใช้เป้าของแต่ละคน)</span>
          <input className={`${field} mt-1`} inputMode="decimal" value={d.target} onChange={(e) => setD({ ...d, target: e.target.value })} placeholder="เช่น 700000" />
        </label>
        <label className="text-xs text-muted">คิดเป็น % แบบ
          <select className={`${field} mt-1`} value={d.scoring_kind} onChange={(e) => setD({ ...d, scoring_kind: e.target.value as SetupDraft["scoring_kind"] })}>
            <option value="ratio">ยอดจริง ÷ เป้า (ยิ่งน้อยยิ่งดี: เป้า ÷ ยอดจริง) · ไม่เกิน 100%</option>
            <option value="steps">เป็นขั้น (ยอดทั้งไตรมาส → %) · ระหว่างขั้นคิดตามสัดส่วน</option>
          </select>
        </label>
        {d.scoring_kind === "steps" && (
          <label className="text-xs text-muted">ขั้นคะแนน <span className="text-muted/70">(ยอด=%, …)</span>
            <input className={`${field} mt-1`} value={d.steps} onChange={(e) => setD({ ...d, steps: e.target.value })} placeholder="3000=100, 4000=50, 5000=0" required />
          </label>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff582d] px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
          {d.id ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />} {d.id ? "บันทึกการแก้ไข" : "เพิ่ม KPI"}
        </button>
        {onDone && d.id && <button type="button" onClick={onDone} className="text-sm text-muted">ยกเลิก</button>}
        <Msg r={r} />
      </div>
    </form>
  );
}

/** Row editing toggle for a draft KPI. */
export function EditRow(props: Parameters<typeof SetupForm>[0] & { initial: SetupDraft }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 text-xs text-[#ff582d]"><Pencil className="h-3.5 w-3.5" /> แก้ไข</button>;
  return (
    <div className="mt-3 rounded-xl border border-border bg-surface-muted/40 p-3">
      <SetupForm {...props} onDone={() => setOpen(false)} />
    </div>
  );
}

const ICON: Record<Exclude<SetupAction, "edit">, React.ElementType> = { delete: Trash2, submit: Send, approve: Check, return: Undo2, unlock: LockOpen };

/** One status button (single KPI or whole team). return / unlock ask for a reason; delete asks to confirm. */
export function StatusButton({ action, label, id, teamId, year, quarter, tone = "plain" }: {
  action: Exclude<SetupAction, "edit">;
  label: string;
  id?: number;
  teamId?: string;
  year?: number;
  quarter?: number;
  tone?: "primary" | "plain" | "danger";
}) {
  const [pending, start] = useTransition();
  const [r, setR] = useState<{ ok: boolean; text: string } | null>(null);
  const Icon = ICON[action];
  function go() {
    let note: string | undefined;
    if (action === "return" || action === "unlock") {
      const v = window.prompt(action === "unlock" ? "เหตุผลที่ปลดล็อก KPI ที่อนุมัติแล้ว (บันทึกไว้)" : "เหตุผลที่ส่งกลับให้แก้ไข");
      if (!v?.trim()) return;
      note = v;
    }
    if (action === "delete" && !window.confirm("ลบ KPI นี้?")) return;
    start(async () => {
      const res = await setupStatusAction({ action, id, team_id: teamId, year, quarter, note });
      setR(res.ok ? { ok: true, text: res.message } : { ok: false, text: res.error });
    });
  }
  const cls = tone === "primary"
    ? "bg-[#ff582d] text-white"
    : tone === "danger" ? "text-rose-700 hover:bg-rose-50" : "border border-border bg-white hover:bg-surface-muted";
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" onClick={go} disabled={pending} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium disabled:opacity-60 ${cls}`}>
        <Icon className="h-3.5 w-3.5" /> {label}
      </button>
      {r && !r.ok && <span className="text-xs text-rose-700 inline-flex items-center gap-1"><X className="h-3 w-3" />{r.text}</span>}
    </span>
  );
}

export function LockedMark() {
  return <Lock className="inline h-3.5 w-3.5 text-muted" aria-label="ล็อก" />;
}

/** Admin: re-freeze a closed quarter with today's numbers (asks for a reason). */
export function RecalcButton({ year, quarter, label }: { year: number; quarter: number; label: string }) {
  const [pending, start] = useTransition();
  const [r, setR] = useState<{ ok: boolean; text: string } | null>(null);
  function go() {
    const note = window.prompt("เหตุผลที่คำนวณไตรมาสนี้ใหม่ (บันทึกไว้) — ตัวเลขทุกคนจะถูกแช่แข็งใหม่ตามข้อมูลวันนี้");
    if (!note?.trim()) return;
    start(async () => {
      const res = await recalcQuarterAction({ year, quarter, note });
      setR(res.ok ? { ok: true, text: res.message } : { ok: false, text: res.error });
    });
  }
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" onClick={go} disabled={pending} className="inline-flex items-center gap-1 rounded-lg border border-border bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-surface-muted disabled:opacity-60">
        <Undo2 className="h-3.5 w-3.5" /> {pending ? "กำลังคำนวณ…" : label}
      </button>
      <Msg r={r} />
    </span>
  );
}

type Answers = { what: string; how: string; when: string; source: string };

/**
 * One row of the year table: view, or edit in place (name · 4 questions · goal) while the quarter is open.
 * With no `row` it is an empty slot ("+ เพิ่ม KPI").
 */
export function KpiYearRow({ row, year, quarter, teamId, editable, topics }: {
  row?: { id: number; topic: string | null; name: string; target: number | null; targetText: string; draft: boolean } & Answers;
  year: number;
  quarter: number;
  teamId: string;
  editable: boolean;
  topics: TopicOption[];
}) {
  const init = () => ({ topic: row?.topic ?? "", name: row?.name ?? "", what: row?.what ?? "", how: row?.how ?? "", when: row?.when ?? "", source: row?.source ?? "", target: row?.target == null ? "" : String(row.target) });
  const [open, setOpen] = useState(false);
  const [d, setD] = useState(init);
  const [r, setR] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const td = "px-4 py-3 align-top";
  const cols = 7;

  function pickTopic(id: string) {
    const t = topics.find((x) => x.id === id);
    if (!t) return setD({ ...d, topic: "" });
    const i = t.measure.search(/ · วัด(รายเดือน|เป็นไตรมาส)/);
    setD({ ...d, topic: t.id, name: t.name, what: i >= 0 ? t.measure.slice(0, i) : t.measure, when: i >= 0 ? t.measure.slice(i + 3) : d.when, how: t.formula, source: t.source });
  }
  function save() {
    const fd = new FormData();
    if (row) fd.set("id", String(row.id));
    fd.set("year", String(year));
    fd.set("quarter", String(quarter));
    fd.set("team_id", teamId);
    fd.set("topic", d.topic);
    fd.set("name", d.name);
    fd.set("measure", d.what);
    fd.set("formula", d.how);
    fd.set("measure_when", d.when);
    fd.set("source", d.source);
    fd.set("target", d.target);
    start(async () => {
      const res = await saveSetupAction(fd);
      setR(res.ok ? null : { ok: false, text: res.error });
      if (res.ok) { setOpen(false); if (!row) setD(init()); }
    });
  }
  function remove() {
    if (!row || !window.confirm(`ลบ KPI "${row.name}"?`)) return;
    start(async () => {
      const res = await deleteSetupAction(row.id);
      if (!res.ok) setR({ ok: false, text: res.error });
    });
  }

  if (!open) {
    if (!row) {
      return (
        <tr className="border-t border-dashed border-border">
          <td className={td} colSpan={cols}>
            {editable
              ? <button type="button" onClick={() => { setD(init()); setOpen(true); }} className="inline-flex items-center gap-1 text-xs text-[#ff582d]"><Plus className="h-3.5 w-3.5" /> เพิ่ม KPI</button>
              : <span className="text-xs text-muted">—</span>}
          </td>
        </tr>
      );
    }
    return (
      <tr className="border-t border-border">
        <td className={`${td} font-medium`}>{row.name}{row.draft && <span className="ml-1 rounded bg-amber-50 px-1 text-[10px] text-amber-700">ร่าง</span>}</td>
        {KPI_QUESTIONS.map((q) => <td key={q.key} className={`${td} whitespace-pre-line`}>{row[q.key] || <span className="text-muted">—</span>}</td>)}
        <td className={`${td} whitespace-nowrap`}>{row.targetText}</td>
        <td className={`${td} whitespace-nowrap`}>
          {editable ? (
            <span className="inline-flex items-center gap-3">
              <button type="button" onClick={() => { setD(init()); setOpen(true); }} className="inline-flex items-center gap-1 text-xs text-[#ff582d]"><Pencil className="h-3.5 w-3.5" /> แก้ไข</button>
              <button type="button" onClick={remove} disabled={pending} className="text-rose-600 disabled:opacity-50" aria-label="ลบ"><Trash2 className="h-3.5 w-3.5" /></button>
            </span>
          ) : <Lock className="h-3.5 w-3.5 text-muted" aria-label="ล็อก" />}
          {r && <p className="mt-1 text-[11px] text-rose-700">{r.text}</p>}
        </td>
      </tr>
    );
  }

  const ta = `${field} min-h-[72px]`;
  return (
    <tr className="border-t border-border bg-[#ff582d]/[0.03]">
      <td className={td}>
        {!row && (
          <select className={`${field} mb-2 text-xs`} value={d.topic} onChange={(e) => pickTopic(e.target.value)}>
            <option value="">KPI ใหม่ (พิมพ์เอง)</option>
            {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        )}
        <input className={field} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="ชื่อ KPI" maxLength={200} />
      </td>
      {KPI_QUESTIONS.map((q) => (
        <td key={q.key} className={td}>
          <textarea className={ta} value={d[q.key]} onChange={(e) => setD({ ...d, [q.key]: e.target.value })} placeholder={q.hint} maxLength={q.key === "how" ? 2000 : 1000} />
        </td>
      ))}
      <td className={td}><input className={field} inputMode="decimal" value={d.target} onChange={(e) => setD({ ...d, target: e.target.value })} placeholder="เป้า" /></td>
      <td className={`${td} whitespace-nowrap`}>
        <div className="flex flex-col items-start gap-1.5">
          <button type="button" onClick={save} disabled={pending} className="inline-flex items-center gap-1 rounded-lg bg-[#ff582d] px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-60">
            <Save className="h-3.5 w-3.5" /> {pending ? "กำลังบันทึก…" : "บันทึก"}
          </button>
          <button type="button" onClick={() => { setOpen(false); setR(null); }} className="text-xs text-muted">ยกเลิก</button>
          {r && <p className="max-w-[160px] text-[11px] text-rose-700">{r.text}</p>}
        </div>
      </td>
    </tr>
  );
}
