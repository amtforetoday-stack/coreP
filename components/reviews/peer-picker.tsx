"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { CheckCircle2, Plus, Search, X } from "lucide-react";
import { submitPeerPicks } from "@/app/performance-360/actions";
import { PEER_PICK_CAP, PEER_TOTAL, SAME_TEAM_MAX } from "@/lib/review-constants";

export type PeerCandidate = {
  id: number;
  name: string;
  job_title: string | null;
  team_id: string | null;
  team_name: string | null;
  /** How many people already picked this person (cap PEER_PICK_CAP). */
  pick_count: number;
};

const NO_TEAM = "ไม่ระบุทีม";

/**
 * Pick 5 peers from everyone eligible: at most 3 from my own team, the rest from any other team.
 * Tapping an empty "+" seat opens a popup listing people grouped by team (my team first).
 * A person already picked by 5 others can't be added (unless already one of mine).
 */
export function PeerPicker({
  cycleId,
  myEmployeeId,
  myTeamId,
  myTeamName,
  demo = false,
  candidates,
  initialPicks,
  onDemoSubmit,
}: {
  cycleId: string;
  myEmployeeId: number;
  myTeamId: string | null;
  myTeamName: string | null;
  /** view-as mode: try the picker, but nothing is saved for the other person */
  demo?: boolean;
  candidates: PeerCandidate[];
  initialPicks: number[];
  /** demo walkthrough: called with the 5 picks instead of saving */
  onDemoSubmit?: (ids: number[]) => void;
}) {
  const total = Math.min(PEER_TOTAL, candidates.length);
  const [picks, setPicks] = useState<number[]>(() => initialPicks.slice(0, total));
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [submitted, setSubmitted] = useState(initialPicks.length === total && total > 0);
  const [error, setError] = useState<string | null>(null);

  const isSame = (c: PeerCandidate) => c.team_id !== null && c.team_id === myTeamId;
  const candidateMap = useMemo(() => new Map(candidates.map((c) => [c.id, c])), [candidates]);
  const picked = picks.map((id) => candidateMap.get(id)).filter((c): c is PeerCandidate => !!c);
  const initialSet = useMemo(() => new Set(initialPicks), [initialPicks]);

  const sameCount = picked.filter(isSame).length;
  const otherCount = picked.length - sameCount;
  const free = total - picks.length;
  const sameLeft = Math.min(free, Math.max(0, SAME_TEAM_MAX - sameCount));
  const atCap = (c: PeerCandidate) => c.pick_count >= PEER_PICK_CAP && !initialSet.has(c.id);
  const canAdd = (c: PeerCandidate) => free > 0 && !atCap(c) && (isSame(c) ? sameLeft > 0 : true);

  const { sameList, teamGroups } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = candidates.filter(
      (c) =>
        !picks.includes(c.id) &&
        (!q || c.name.toLowerCase().includes(q) || (c.job_title ?? "").toLowerCase().includes(q) || (c.team_name ?? "").toLowerCase().includes(q)),
    );
    const byTeam = new Map<string, PeerCandidate[]>();
    for (const c of list) {
      if (c.team_id !== null && c.team_id === myTeamId) continue;
      const k = c.team_name ?? NO_TEAM;
      byTeam.set(k, [...(byTeam.get(k) ?? []), c]);
    }
    const groups = [...byTeam.entries()].sort(([a], [b]) => (a === NO_TEAM ? 1 : b === NO_TEAM ? -1 : a.localeCompare(b, "th")));
    return { sameList: list.filter((c) => c.team_id !== null && c.team_id === myTeamId), teamGroups: groups };
  }, [candidates, picks, query, myTeamId]);

  const demoKey = `cp-demo-peers:${cycleId}:${myEmployeeId}`;
  useEffect(() => {
    if (!demo) return;
    try {
      const saved = JSON.parse(localStorage.getItem(demoKey) ?? "null");
      if (Array.isArray(saved) && saved.every((x) => typeof x === "number")) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setPicks(saved.slice(0, total));
        setSubmitted(saved.length === total);
      }
    } catch {}
  }, [demo, demoKey, total]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function add(c: PeerCandidate) {
    if (!canAdd(c)) return;
    setError(null);
    setSubmitted(false);
    setPicks((p) => [...p, c.id]);
    setQuery("");
    if (picks.length + 1 >= total) setOpen(false);
  }

  function remove(id: number) {
    setSubmitted(false);
    setError(null);
    setPicks((p) => p.filter((x) => x !== id));
  }

  function handleSubmit() {
    if (picks.length !== total) return;
    if (demo) {
      // view-as: behave like a real save, but keep the picks only in this browser
      try {
        localStorage.setItem(demoKey, JSON.stringify(picks));
      } catch {}
      setError(null);
      setSubmitted(true);
      onDemoSubmit?.(picks);
      return;
    }
    startTransition(async () => {
      const res = await submitPeerPicks(cycleId, picks);
      if (res.ok) {
        setError(null);
        setSubmitted(true);
      } else {
        setError(res.error ?? "บันทึกไม่สำเร็จ");
      }
    });
  }

  const ready = picks.length === total && total > 0;
  const ordered = [...picked.filter(isSame), ...picked.filter((c) => !isSame(c))];
  const myTeamLabel = myTeamName ?? "ทีมของคุณ";

  const group = (title: string, left: number | null, list: PeerCandidate[], key = title) => (
    <div key={key}>
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-surface px-4 py-2 text-[11px]">
        <span className="font-bold">{title}</span>
        {left !== null && (
          <span className={left > 0 ? "text-text-secondary" : "font-bold text-orange-600"}>{left > 0 ? `เลือกได้อีก ${left} คน` : "ครบแล้ว"}</span>
        )}
      </div>
      {list.length === 0 ? (
        <p className="px-4 py-4 text-center text-xs text-text-secondary">{query ? "ไม่พบชื่อ" : "ไม่มีรายชื่อ"}</p>
      ) : (
        <ul>
          {list.map((c) => {
            const addable = canAdd(c);
            const full = atCap(c);
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => add(c)}
                  disabled={!addable}
                  title={full ? `ถูกเลือกครบ ${PEER_PICK_CAP} คนแล้ว` : undefined}
                  className={`flex w-full items-center gap-3 border-b border-border/50 px-4 py-3 text-left last:border-0 ${addable ? "cursor-pointer hover:bg-primary/5" : "cursor-not-allowed opacity-40"}`}
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">{c.name[0]?.toUpperCase()}</div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{c.name}</p>
                    <p className="truncate text-[11px] text-text-secondary">{c.job_title || "—"}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${full ? "bg-red-50 text-red-700" : c.pick_count >= 3 ? "bg-orange-50 text-orange-700" : "bg-surface-muted text-text-secondary"}`}
                    title={`มีคนเลือกไปแล้ว ${c.pick_count} / ${PEER_PICK_CAP}`}
                  >
                    {c.pick_count}/{PEER_PICK_CAP}
                  </span>
                  {addable && <Plus size={14} className="shrink-0 text-primary" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  if (total === 0) {
    return <p className="rounded-2xl border border-border bg-surface p-6 text-center text-sm text-text-secondary">ยังไม่มีเพื่อนร่วมงานที่เข้าเกณฑ์รอบนี้ให้เลือก</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold">เลือกเพื่อนร่วมงานที่อยากให้ประเมินคุณ</h2>
        <p className="mt-1 text-sm text-text-secondary">
          เลือก {total} คนที่ทำงานด้วยบ่อย — {myTeamLabel} ไม่เกิน {SAME_TEAM_MAX} คน (เลือกแล้ว {sameCount}) · ที่เหลือจากทีมอื่น (เลือกแล้ว {otherCount}) · หัวหน้าจะคัดให้เหลือ 3 คนอีกที
        </p>
      </div>

      <div className="grid grid-cols-5 gap-2">
        {Array.from({ length: total }).map((_, i) => {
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
                {c.team_name ?? (same ? "ทีมของคุณ" : NO_TEAM)}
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
                <p className="font-bold">เลือกคนที่ {Math.min(picks.length + 1, total)} จาก {total}</p>
                <p className="text-[11px] text-text-secondary">
                  {myTeamLabel} {sameCount}/{SAME_TEAM_MAX} · ทีมอื่น {otherCount} · รวม {picks.length}/{total}
                </p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="ปิด" className="rounded-full p-1.5 hover:bg-surface-muted">
                <X size={16} />
              </button>
            </div>
            <div className="border-b border-border px-4 py-3">
              <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2">
                <Search size={14} className="shrink-0 text-text-secondary" />
                <input autoFocus type="text" placeholder="ค้นหาชื่อ, ตำแหน่ง, หรือทีม..." value={query} onChange={(e) => setQuery(e.target.value)} className="flex-1 bg-transparent text-sm outline-none" />
              </div>
            </div>
            <div className="overflow-y-auto">
              {myTeamId && group(`${myTeamLabel} · ทีมของคุณ`, sameLeft, sameList, "__mine")}
              {teamGroups.length > 0 && (
                <p className={`border-b border-border px-4 py-2 text-[11px] font-bold ${free > 0 ? "bg-surface-muted text-text-secondary" : "bg-orange-50 text-orange-700"}`}>
                  {free > 0 ? `ทีมอื่น ๆ เลือกได้อีก ${free} คน` : `เลือกครบ ${total} คนแล้ว`}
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
          บันทึกรายชื่อ peer เรียบร้อยแล้ว — แก้ไขได้จนกว่า HR จะเลื่อนไปขั้นหัวหน้าคัด peer
          {demo && " (โหมดดูแทน: เก็บไว้ในเบราว์เซอร์นี้เท่านั้น)"}
        </div>
      )}

      <button
        type="button"
        onClick={ready ? handleSubmit : () => setOpen(true)}
        disabled={isPending}
        className="jr-gradient w-full rounded-2xl py-3 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {isPending ? "กำลังส่ง..." : ready ? "ยืนยันส่ง Peer Picks →" : `เลือกอีก ${total - picks.length} คน`}
      </button>
    </div>
  );
}
