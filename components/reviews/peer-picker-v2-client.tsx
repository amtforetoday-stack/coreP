"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { CheckCircle2, Plus, Search, X } from "lucide-react";
import { savePeerPicks } from "@/app/reviews/actions";

type Candidate = {
  id: number;
  name: string;
  job_title: string | null;
  team_id: string | null;
  team_name: string | null;
};

const SAME_TEAM_MAX = 3;
const TOTAL = 5;

/**
 * Pick 5 peers: 3 from my own team + 2 from other teams (owner 2026-12-08: an AM picks 3 AMs, the other 2 from other teams).
 * If my team has fewer than 3 people to pick, the missing same-team seats go to other teams so nobody gets stuck.
 * Tapping an empty "+" seat opens a popup to choose someone.
 */
export function PeerPickerV2Client({
  cycleId,
  myEmployeeId,
  myTeamId,
  myTeamName,
  demo = false,
  candidates,
  initialPicks,
}: {
  cycleId: string;
  myEmployeeId: number;
  myTeamId: string | null;
  myTeamName: string | null;
  /** view-as mode: try the picker, but nothing is saved for the other person */
  demo?: boolean;
  candidates: Candidate[];
  initialPicks: number[];
}) {
  const [picks, setPicks] = useState<number[]>(() => initialPicks.slice(0, TOTAL));
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [submitted, setSubmitted] = useState(initialPicks.length === TOTAL);
  const [error, setError] = useState<string | null>(null);

  const isSame = (c: Candidate) => c.team_id !== null && c.team_id === myTeamId;
  const candidateMap = useMemo(() => new Map(candidates.map((c) => [c.id, c])), [candidates]);
  const picked = picks.map((id) => candidateMap.get(id)).filter((c): c is Candidate => !!c);

  // seats: 3 same-team (fewer if my team is smaller) + the rest from other teams
  // own team: at most 3 (0–3 is fine); every other seat can be anyone from other teams
  const sameMax = SAME_TEAM_MAX;
  const sameCount = picked.filter(isSame).length;
  const otherCount = picked.length - sameCount;
  const free = TOTAL - picks.length;
  const sameLeft = Math.min(free, Math.max(0, sameMax - sameCount));
  const otherLeft = free;

  const canAdd = (c: Candidate) => picks.length < TOTAL && (isSame(c) ? sameLeft > 0 : otherLeft > 0);

  const teamLabel = (c: Candidate) => c.team_name ?? "ไม่ระบุทีม";
  const { sameList, teamGroups } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = candidates.filter(
      (c) =>
        !picks.includes(c.id) &&
        (!q || c.name.toLowerCase().includes(q) || (c.job_title ?? "").toLowerCase().includes(q) || (c.team_name ?? "").toLowerCase().includes(q)),
    );
    const byTeam = new Map<string, Candidate[]>();
    for (const c of list) if (!isSame(c)) byTeam.set(teamLabel(c), [...(byTeam.get(teamLabel(c)) ?? []), c]);
    const teamGroups = [...byTeam.entries()].sort(([a], [b]) => (a === "ไม่ระบุทีม" ? 1 : b === "ไม่ระบุทีม" ? -1 : a.localeCompare(b, "th")));
    return { sameList: list.filter(isSame), teamGroups };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidates, picks, query, myTeamId]);

  const demoKey = `cp-demo-peers:${cycleId}:${myEmployeeId}`;
  useEffect(() => {
    if (!demo) return;
    try {
      const saved = JSON.parse(localStorage.getItem(demoKey) ?? "null");
      if (Array.isArray(saved) && saved.every((x) => typeof x === "number")) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setPicks(saved.slice(0, TOTAL));
        setSubmitted(saved.length === TOTAL);
      }
    } catch {}
  }, [demo, demoKey]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function add(c: Candidate) {
    if (!canAdd(c)) return;
    setError(null);
    setSubmitted(false);
    setPicks((p) => [...p, c.id]);
    setQuery("");
    if (picks.length + 1 >= TOTAL) setOpen(false);
  }

  function remove(id: number) {
    setSubmitted(false);
    setError(null);
    setPicks((p) => p.filter((x) => x !== id));
  }

  function handleSubmit() {
    if (picks.length !== TOTAL) return;
    if (demo) {
      // demo: behave exactly like a real save, but keep the picks only in this browser
      try { localStorage.setItem(demoKey, JSON.stringify(picks)); } catch {}
      setError(null);
      setSubmitted(true);
      return;
    }
    startTransition(async () => {
      try {
        await savePeerPicks(cycleId, myEmployeeId, picks);
        setSubmitted(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
      }
    });
  }

  const ready = picks.length === TOTAL;
  const ordered = [...picked.filter(isSame), ...picked.filter((c) => !isSame(c))];

  const group = (title: string, left: number | null, list: Candidate[], key = title) => (
    <div key={key}>
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-surface px-4 py-2 text-[11px]">
        <span className="font-bold">{title}</span>
        {left !== null && <span className={left > 0 ? "text-text-secondary" : "font-bold text-orange-600"}>{left > 0 ? `เลือกได้อีก ${left} คน` : "ครบแล้ว"}</span>}
      </div>
      {list.length === 0 ? (
        <p className="px-4 py-4 text-center text-xs text-text-secondary">{query ? "ไม่พบชื่อ" : "ไม่มีรายชื่อ"}</p>
      ) : (
        <ul>
          {list.map((c) => {
            const addable = canAdd(c);
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => add(c)}
                  disabled={!addable}
                  className={`flex w-full items-center gap-3 border-b border-border/50 px-4 py-3 text-left last:border-0 ${addable ? "cursor-pointer hover:bg-primary/5" : "cursor-not-allowed opacity-40"}`}
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">{c.name[0]?.toUpperCase()}</div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{c.name}</p>
                    <p className="truncate text-[11px] text-text-secondary">{c.job_title || "—"}</p>
                  </div>
                  {addable && <Plus size={14} className="shrink-0 text-primary" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold">เลือก peer ที่ประเมินคุณ</h2>
        <p className="mt-1 text-sm text-text-secondary">
          เลือก 5 คนที่ทำงานด้วยบ่อย — {myTeamName ?? "ทีมของคุณ"} ไม่เกิน {sameMax} คน (เลือกแล้ว {sameCount}) · ที่เหลือจากทีมอื่น (เลือกแล้ว {otherCount})
        </p>
      </div>

      <div className="grid grid-cols-5 gap-2">
        {Array.from({ length: TOTAL }).map((_, i) => {
          const c = ordered[i];
          if (!c) {
            return (
              <button
                key={i}
                type="button"
                onClick={() => setOpen(true)}
                className="flex flex-col items-center gap-1.5 rounded-2xl border border-dashed border-border bg-background p-3 text-center transition-colors hover:border-primary/50 hover:bg-primary/5"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-dashed border-border">
                  <Plus size={16} className="text-text-secondary" />
                </div>
                <p className="text-[10px] text-text-secondary">คนที่ {i + 1}</p>
              </button>
            );
          }
          const same = isSame(c);
          return (
            <div key={c.id} className="relative flex flex-col items-center gap-1.5 rounded-2xl border border-primary/40 bg-primary/5 p-3 text-center">
              <div className="jr-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white">{c.name[0]?.toUpperCase()}</div>
              <p className="line-clamp-2 w-full text-[10px] font-bold leading-tight">{c.name.split(" ")[0]}</p>
              <span className={`line-clamp-2 rounded-full px-1.5 py-0.5 text-[9px] font-bold ${same ? "bg-blue-50 text-blue-700" : "bg-purple-50 text-purple-700"}`}>
                {c.team_name ?? (same ? "ทีมของคุณ" : "ไม่ระบุทีม")}
              </span>
              <button
                type="button"
                onClick={() => remove(c.id)}
                aria-label={`เอา ${c.name} ออก`}
                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-border bg-white hover:border-red-200 hover:bg-red-50"
              >
                <X size={10} className="text-text-secondary" />
              </button>
            </div>
          );
        })}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" className="flex max-h-[80vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <p className="font-bold">เลือกคนที่ {Math.min(picks.length + 1, TOTAL)} จาก {TOTAL}</p>
                <p className="text-[11px] text-text-secondary">{myTeamName ?? "ทีมของคุณ"} {sameCount}/{sameMax} · ทีมอื่น {otherCount} · รวม {picks.length}/{TOTAL}</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="ปิด" className="rounded-full p-1.5 hover:bg-surface"><X size={16} /></button>
            </div>
            <div className="border-b border-border px-4 py-3">
              <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2">
                <Search size={14} className="shrink-0 text-text-secondary" />
                <input autoFocus type="text" placeholder="ค้นหาชื่อ, ตำแหน่ง, หรือทีม..." value={query} onChange={(e) => setQuery(e.target.value)} className="flex-1 bg-transparent text-sm outline-none" />
              </div>
            </div>
            <div className="overflow-y-auto">
              {group(`${myTeamName ?? "ทีมของคุณ"} · ทีมของคุณ`, sameLeft, sameList)}
              {teamGroups.length > 0 && (
                <p className={`border-b border-border px-4 py-2 text-[11px] font-bold ${otherLeft > 0 ? "bg-surface text-text-secondary" : "bg-orange-50 text-orange-700"}`}>
                  {otherLeft > 0 ? `ทีมอื่น ๆ เลือกได้อีก ${otherLeft} คน` : "เลือกครบ 5 คนแล้ว"}
                </p>
              )}
              {teamGroups.map(([team, list]) => group(team, null, list, team))}
              {query && sameList.length === 0 && teamGroups.length === 0 && <p className="px-4 py-6 text-center text-sm text-text-secondary">ไม่พบชื่อ</p>}
            </div>
          </div>
        </div>
      )}

      {error && <p className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

      {submitted && (
        <div className="flex items-center gap-2 rounded-xl border border-green-100 bg-green-50 px-4 py-3 text-sm text-green-700">
          <CheckCircle2 size={16} />
          บันทึก peer picks เรียบร้อยแล้ว — สามารถแก้ไขได้จนกว่า HR จะปิด phase นี้
        </div>
      )}

      <button
        type="button"
        onClick={ready ? handleSubmit : () => setOpen(true)}
        disabled={isPending}
        className="jr-gradient w-full rounded-2xl py-3 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {isPending ? "กำลังส่ง..." : ready ? "ยืนยันส่ง Peer Picks →" : `เลือกอีก ${TOTAL - picks.length} คน`}
      </button>
    </div>
  );
}
