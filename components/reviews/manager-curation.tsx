"use client";

import { useMemo, useState, useTransition } from "react";
import { CheckCircle2, Plus, RefreshCw, Search, UserPlus, X } from "lucide-react";
import { submitManagerCuration } from "@/app/performance-360/actions";
import { CURATE_TARGET, PEER_REVIEW_MAX } from "@/lib/review-constants";

export type CurationCandidate = {
  id: number;
  name: string;
  job_title: string | null;
  team_name: string | null;
  /** How many people this person already reviews as a peer this round (cap PEER_REVIEW_MAX). */
  pick_count: number;
};

export type CurationReport = {
  id: number;
  name: string;
  job_title: string | null;
  team_name: string | null;
  /** The bot's proposal from ClickUp (up to 3). */
  employee_picks: CurationCandidate[];
  /** What the manager confirmed (empty = not confirmed yet). */
  manager_picks: number[];
  /** Boss + direct reports — they already review each other, so not allowed as peers. */
  exclude?: number[];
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
          <h2 className="text-lg font-bold">คอนเฟิร์ม peer ให้ลูกน้อง</h2>
        </div>
        <p className="text-xs leading-relaxed text-text-secondary">
          รอบ <strong>{cycleName}</strong> · ระบบเลือกเพื่อนร่วมงานให้คนละ <strong>{CURATE_TARGET} คน</strong> จากคนที่ทำงานร่วมกันใน ClickUp. ถ้าถูกต้องกด
          <strong> คอนเฟิร์ม</strong> · ถ้าระบบหาไม่ครบหรือไม่เหมาะ กด<strong>เปลี่ยนคน</strong>หรือ<strong>เพิ่มคนอื่น</strong>ได้. กฎ: คนหนึ่งประเมิน peer ได้ไม่เกิน {PEER_REVIEW_MAX} คน
          และหัวหน้า/ลูกน้องของคนนั้นเลือกเป็น peer ไม่ได้.
          {isLeadership && " ในฐานะ HR / C-Level คุณคอนเฟิร์มให้ใครก็ได้ในบริษัท"}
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
  const [initial] = useState(() => (report.manager_picks.length ? report.manager_picks : report.employee_picks.map((p) => p.id)));
  const [selected, setSelected] = useState<Set<number>>(() => new Set(initial));
  const [saved, setSaved] = useState(report.manager_picks.length > 0);
  const initialSet = useMemo(() => new Set(initial), [initial]);
  const exclude = useMemo(() => new Set(report.exclude ?? []), [report.exclude]);
  /** peer reviews this person already has for OTHER subjects */
  const loadOf = (c: CurationCandidate) => c.pick_count - (initialSet.has(c.id) ? 1 : 0);
  const isFull = (c: CurationCandidate) => loadOf(c) >= PEER_REVIEW_MAX;
  const [showAdd, setShowAdd] = useState(false);
  /** When set, the search panel replaces this person instead of adding one more. */
  const [swapFor, setSwapFor] = useState<number | null>(null);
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
    const c = poolById.get(id);
    if (c && isFull(c)) {
      setErr(`${c.name} ประเมิน peer ครบ ${PEER_REVIEW_MAX} คนแล้ว — เลือกคนอื่น`);
      return;
    }
    const next = new Set(selected);
    if (swapFor != null) next.delete(swapFor);
    if (next.size >= target) {
      setErr(`เลือกได้ ${target} คนเท่านั้น — เอาคนอื่นออกก่อน`);
      return;
    }
    next.add(id);
    change(next);
    setShowAdd(false);
    setSwapFor(null);
    setFilter("");
  }

  const outsideFiltered = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return pool
      .filter((c) => c.id !== report.id && !exclude.has(c.id) && !employeePickIds.has(c.id) && !selected.has(c.id))
      .filter((c) => !needle || [c.name, c.job_title ?? "", c.team_name ?? ""].join(" ").toLowerCase().includes(needle))
      .slice(0, 30);
  }, [pool, filter, employeePickIds, selected, report.id, exclude]);

  function save() {
    if (selected.size !== target) {
      setErr(`ต้องเลือก ${target} คนพอดี`);
      return;
    }
    if (onDemoSave) {
      onDemoSave(report.id, [...selected]);
      setMsg("คอนเฟิร์มเรียบร้อย (จำลอง)");
      setSaved(true);
      return;
    }
    startTransition(async () => {
      const res = await submitManagerCuration(cycleId, report.id, [...selected]);
      if (res.ok) {
        setMsg("คอนเฟิร์มเรียบร้อย");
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
        {saved ? (
          <span className="shrink-0 rounded-full bg-green-50 px-1.5 py-0.5 text-[10px] font-bold text-green-700">คอนเฟิร์มแล้ว</span>
        ) : report.employee_picks.length >= target ? (
          <span className="shrink-0 rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">ระบบเลือกครบ · รอคอนเฟิร์ม</span>
        ) : (
          <span className="shrink-0 rounded-full bg-orange-50 px-1.5 py-0.5 text-[10px] font-bold text-orange-700">
            ระบบหาได้ {report.employee_picks.length}/{target} · เลือกเพิ่ม
          </span>
        )}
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
          {pending ? "กำลังบันทึก…" : "คอนเฟิร์ม"}
        </button>
      </div>

      {err && <p className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-xs font-medium text-red-600">{err}</p>}
      {msg && <p className="rounded-lg border border-green-100 bg-green-50 px-3 py-2 text-xs font-medium text-green-700">{msg}</p>}

      {combined.length === 0 ? (
        <p className="text-xs italic text-text-secondary">ระบบไม่เจอคนที่ทำงานร่วมกันใน ClickUp — เลือกเองจากด้านล่าง</p>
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
                    {isOutsider ? (
                      <span className="ml-1.5 rounded-full bg-orange-50 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-orange-700">หัวหน้าเพิ่ม</span>
                    ) : (
                      <span className="ml-1.5 rounded-full bg-blue-50 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-blue-700">ระบบเลือกจาก ClickUp</span>
                    )}
                  </p>
                  <p className="truncate text-[10px] text-text-secondary">{line(c)}</p>
                </div>
                {!readOnly && isPicked && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setErr(null);
                      setSwapFor(c.id);
                      setShowAdd(true);
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-surface px-2 py-1 text-[11px] font-bold text-text-secondary hover:border-primary/50 hover:text-primary"
                  >
                    <RefreshCw size={11} /> เปลี่ยนคน
                  </button>
                )}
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
              onClick={() => {
                setSwapFor(null);
                setShowAdd(true);
              }}
              disabled={selected.size >= target}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline disabled:opacity-40"
            >
              <Plus size={12} />
              เพิ่มคนอื่น
            </button>
          ) : (
            <div className="space-y-2 rounded-xl border border-border bg-background p-2">
              {swapFor != null && (
                <p className="px-1 text-[11px] font-bold">
                  เปลี่ยน {poolById.get(swapFor)?.name ?? combined.find((c) => c.id === swapFor)?.name} เป็น…
                </p>
              )}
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
                <button type="button" onClick={() => { setShowAdd(false); setSwapFor(null); setFilter(""); }} className="p-1 text-text-secondary hover:text-foreground" aria-label="ปิด">
                  <X size={13} />
                </button>
              </div>
              {outsideFiltered.length > 0 ? (
                <ul className="max-h-[220px] divide-y divide-border overflow-y-auto">
                  {outsideFiltered.map((c) => (
                    <li key={c.id} onClick={() => addOutsider(c.id)} className={`flex items-center gap-2 p-2 ${isFull(c) ? "cursor-not-allowed opacity-40" : "cursor-pointer hover:bg-surface"}`}>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold">{c.name}</p>
                        <p className="truncate text-[10px] text-text-secondary">{line(c)}</p>
                      </div>
                      {isFull(c) && <span className="shrink-0 text-[10px] text-text-secondary">ประเมินเพื่อนครบแล้ว</span>}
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
