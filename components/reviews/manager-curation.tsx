"use client";

import { useMemo, useState, useTransition } from "react";
import { CheckCircle2, Plus, Search, UserPlus, X } from "lucide-react";
import { submitManagerCuration } from "@/app/performance-360/actions";
import { CURATE_TARGET } from "@/lib/review-constants";

export type CurationCandidate = {
  id: number;
  name: string;
  job_title: string | null;
  team_name: string | null;
  pick_count: number;
};

export type CurationReport = {
  id: number;
  name: string;
  job_title: string | null;
  team_name: string | null;
  /** The (up to 5) people this report picked — by hand or auto-matched. */
  employee_picks: CurationCandidate[];
  /** What has been saved by a curator already. */
  manager_picks: number[];
};

const line = (c: { job_title: string | null; team_name: string | null }) => [c.job_title, c.team_name].filter(Boolean).join(" · ") || "—";

export function ManagerCuration({
  cycleId,
  cycleName,
  reports,
  pool,
  readOnly,
  isLeadership,
  onDemoSave,
}: {
  cycleId: string;
  cycleName: string;
  reports: CurationReport[];
  /** Everyone eligible — curators may swap in anyone outside the employee's picks. */
  pool: CurationCandidate[];
  readOnly: boolean;
  isLeadership: boolean;
  /** demo walkthrough: called instead of saving to the DB */
  onDemoSave?: (reportId: number, ids: number[]) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="space-y-1 rounded-2xl border border-border bg-surface p-5">
        <div className="flex items-center gap-2">
          <UserPlus size={18} className="text-primary" />
          <h2 className="text-lg font-bold">คัดรายชื่อ peer (Manager curation)</h2>
        </div>
        <p className="text-xs leading-relaxed text-text-secondary">
          รอบ <strong>{cycleName}</strong> · คัดจาก 5 คนที่ลูกน้องเลือกให้เหลือ <strong>{CURATE_TARGET} คน</strong>. ถ้าคิดว่าคนอื่นเหมาะกว่า
          <strong> เพิ่มจากภายนอก</strong>ได้ (เอาคนใน 5 คนออกก่อน แล้วเพิ่มคนอื่น).
          {isLeadership && " ในฐานะผู้บริหาร คุณคัดให้ใครก็ได้ในบริษัท"}
        </p>
        {readOnly && <p className="text-xs font-bold text-amber-700">โหมดดูแทน — ดูได้อย่างเดียว</p>}
      </div>

      <div className="space-y-3">
        {reports.map((r) => (
          <ReportCard key={r.id} cycleId={cycleId} report={r} pool={pool} readOnly={readOnly} onDemoSave={onDemoSave} />
        ))}
        {reports.length === 0 && (
          <div className="rounded-2xl border border-border bg-surface p-10 text-center text-sm text-text-secondary">ไม่มีลูกน้องที่ต้องคัดในรอบนี้</div>
        )}
      </div>
    </div>
  );
}

function ReportCard({
  cycleId,
  report,
  pool,
  readOnly,
  onDemoSave,
}: {
  cycleId: string;
  report: CurationReport;
  pool: CurationCandidate[];
  readOnly: boolean;
  onDemoSave?: (reportId: number, ids: number[]) => void;
}) {
  const target = Math.min(CURATE_TARGET, pool.filter((c) => c.id !== report.id).length);
  const [selected, setSelected] = useState<Set<number>>(() => new Set(report.manager_picks));
  const [saved, setSaved] = useState(report.manager_picks.length > 0);
  const [showAdd, setShowAdd] = useState(false);
  const [filter, setFilter] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const employeePickIds = useMemo(() => new Set(report.employee_picks.map((p) => p.id)), [report.employee_picks]);
  const poolById = useMemo(() => new Map(pool.map((c) => [c.id, c])), [pool]);

  // Original picks + anyone added from outside (saved or just added).
  const combined = useMemo(() => {
    const outsiders = [...selected].filter((id) => !employeePickIds.has(id)).map((id) => poolById.get(id)).filter((c): c is CurationCandidate => !!c);
    return [...report.employee_picks, ...outsiders];
  }, [report.employee_picks, selected, employeePickIds, poolById]);

  function change(next: Set<number>) {
    setErr(null);
    setMsg(null);
    setSaved(false);
    setSelected(next);
  }

  function toggle(id: number) {
    if (readOnly) return;
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else {
      if (next.size >= target) {
        setErr(`เลือกได้ ${target} คนเท่านั้น — เอาคนอื่นออกก่อน`);
        return;
      }
      next.add(id);
    }
    change(next);
  }

  function addOutsider(id: number) {
    if (selected.has(id)) return;
    if (selected.size >= target) {
      setErr(`เลือกได้ ${target} คนเท่านั้น — เอาคนอื่นออกก่อน`);
      return;
    }
    change(new Set([...selected, id]));
    setShowAdd(false);
    setFilter("");
  }

  const outsideFiltered = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return pool
      .filter((c) => c.id !== report.id && !employeePickIds.has(c.id) && !selected.has(c.id))
      .filter((c) => !needle || [c.name, c.job_title ?? "", c.team_name ?? ""].join(" ").toLowerCase().includes(needle))
      .slice(0, 30);
  }, [pool, filter, employeePickIds, selected, report.id]);

  function save() {
    if (selected.size !== target) {
      setErr(`ต้องเลือก ${target} คนพอดี`);
      return;
    }
    if (onDemoSave) {
      onDemoSave(report.id, [...selected]);
      setMsg("บันทึกการคัดเรียบร้อย (จำลอง)");
      setSaved(true);
      return;
    }
    startTransition(async () => {
      const res = await submitManagerCuration(cycleId, report.id, [...selected]);
      if (res.ok) {
        setMsg("บันทึกการคัดเรียบร้อย");
        setSaved(true);
      } else setErr(res.error ?? "บันทึกไม่สำเร็จ");
    });
  }

  const canSubmit = selected.size === target && !readOnly;

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-surface p-5">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">{report.name}</p>
          <p className="truncate text-[11px] text-text-secondary">{line(report)}</p>
        </div>
        {saved && !msg && <span className="shrink-0 rounded-full bg-green-50 px-1.5 py-0.5 text-[10px] font-bold text-green-700">คัดแล้ว</span>}
        <div className="shrink-0 text-xs">
          <span className={selected.size === target ? "font-bold text-green-700" : "font-bold"}>{selected.size}</span> / {target}
        </div>
        <button
          type="button"
          onClick={save}
          disabled={!canSubmit || pending}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
        >
          <CheckCircle2 size={12} />
          {pending ? "กำลังบันทึก…" : "บันทึก"}
        </button>
      </div>

      {err && <p className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-xs font-medium text-red-600">{err}</p>}
      {msg && <p className="rounded-lg border border-green-100 bg-green-50 px-3 py-2 text-xs font-medium text-green-700">{msg}</p>}

      {combined.length === 0 ? (
        <p className="text-xs italic text-text-secondary">ลูกน้องยังไม่ได้เลือก peer — เพิ่มคนเองจากด้านล่าง</p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-background">
          {combined.map((c) => {
            const isPicked = selected.has(c.id);
            const isOutsider = !employeePickIds.has(c.id);
            return (
              <li
                key={c.id}
                onClick={() => toggle(c.id)}
                className={`flex items-center gap-3 p-2.5 transition-colors ${readOnly ? "" : "cursor-pointer"} ${isPicked ? "bg-primary/5" : "hover:bg-surface"}`}
              >
                <div className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 ${isPicked ? "border-primary bg-primary text-white" : "border-border bg-background"}`}>
                  {isPicked && <CheckCircle2 size={12} strokeWidth={3} />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold">
                    {c.name}
                    {isOutsider && <span className="ml-1.5 rounded-full bg-orange-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-orange-700">เพิ่มจากภายนอก</span>}
                  </p>
                  <p className="truncate text-[10px] text-text-secondary">{line(c)}</p>
                </div>
                <span className="shrink-0 rounded-full bg-surface-muted px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-text-secondary" title={`มีคนเลือก ${c.pick_count} คน`}>
                  {c.pick_count} picks
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {!readOnly && (
        <div>
          {!showAdd ? (
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              disabled={selected.size >= target}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline disabled:opacity-40"
            >
              <Plus size={12} />
              เพิ่มคนนอก 5 คนที่เลือก
            </button>
          ) : (
            <div className="space-y-2 rounded-xl border border-border bg-background p-2">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
                  <input
                    autoFocus
                    type="search"
                    placeholder="ค้นหา ชื่อ / ตำแหน่ง / ทีม"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    className="w-full rounded-lg border border-border bg-surface py-1.5 pl-8 pr-3 text-xs"
                  />
                </div>
                <button type="button" onClick={() => { setShowAdd(false); setFilter(""); }} className="p-1 text-text-secondary hover:text-foreground" aria-label="ปิด">
                  <X size={13} />
                </button>
              </div>
              {outsideFiltered.length > 0 ? (
                <ul className="max-h-[220px] divide-y divide-border overflow-y-auto">
                  {outsideFiltered.map((c) => (
                    <li key={c.id} onClick={() => addOutsider(c.id)} className="flex cursor-pointer items-center gap-2 p-2 hover:bg-surface">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold">{c.name}</p>
                        <p className="truncate text-[10px] text-text-secondary">{line(c)}</p>
                      </div>
                      <span className="shrink-0 rounded-full bg-surface-muted px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-text-secondary">{c.pick_count} picks</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-3 text-center text-[11px] text-text-secondary">{filter.trim() ? "ไม่พบรายชื่อที่ตรงกัน" : "ไม่มีรายชื่อ"}</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
