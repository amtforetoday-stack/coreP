"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Search, User } from "lucide-react";
import { savePeerPicks } from "@/app/reviews/actions";

type Candidate = {
  id: number;
  name: string;
  job_title: string | null;
};

export function PeerPickerClient({
  cycleId,
  myEmployeeId,
  candidates,
  initialPicks,
  targetCount,
}: {
  cycleId: string;
  myEmployeeId: number;
  candidates: Candidate[];
  initialPicks: number[];
  targetCount: number;
}) {
  const [picks, setPicks] = useState<Set<number>>(new Set(initialPicks));
  const [query, setQuery] = useState("");
  const [isPending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);

  const filtered = candidates.filter((c) =>
    c.name.toLowerCase().includes(query.toLowerCase()) ||
    (c.job_title ?? "").toLowerCase().includes(query.toLowerCase()),
  );

  function toggle(id: number) {
    setSaved(false);
    setPicks((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else if (next.size < targetCount) {
        next.add(id);
      }
      return next;
    });
  }

  function handleSave() {
    startTransition(async () => {
      await savePeerPicks(cycleId, myEmployeeId, Array.from(picks));
      setSaved(true);
    });
  }

  const ready = picks.size === targetCount;

  return (
    <div className="bg-surface border border-border rounded-2xl p-5 space-y-4">
      <div>
        <h2 className="font-bold text-lg">เลือก peer {targetCount} คน</h2>
        <p className="text-xs text-text-secondary mt-1">
          เลือกคนที่คุณทำงานด้วยบ่อย เพื่อให้ประเมินคุณ ({picks.size}/{targetCount} เลือกแล้ว)
        </p>
      </div>

      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
        <input
          type="text"
          placeholder="ค้นหาชื่อหรือตำแหน่ง..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full pl-8 pr-3 py-2 text-sm bg-background border border-border rounded-xl focus:outline-none focus:border-primary/60"
        />
      </div>

      <ul className="space-y-1.5 max-h-80 overflow-y-auto">
        {filtered.map((c) => {
          const selected = picks.has(c.id);
          const disabled = !selected && picks.size >= targetCount;
          return (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => toggle(c.id)}
                disabled={disabled}
                className={[
                  "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left transition-colors",
                  selected
                    ? "border-primary/60 bg-primary/5"
                    : disabled
                      ? "border-border bg-background opacity-40 cursor-not-allowed"
                      : "border-border bg-background hover:border-primary/40",
                ].join(" ")}
              >
                <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold shrink-0">
                  {c.name[0].toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold truncate">{c.name}</p>
                  {c.job_title && (
                    <p className="text-[11px] text-text-secondary truncate">{c.job_title}</p>
                  )}
                </div>
                {selected && (
                  <CheckCircle2 size={16} className="text-primary shrink-0" />
                )}
                {!selected && !disabled && (
                  <User size={16} className="text-text-secondary shrink-0 opacity-40" />
                )}
              </button>
            </li>
          );
        })}
        {filtered.length === 0 && (
          <li className="text-center text-sm text-text-secondary py-6">ไม่พบพนักงาน</li>
        )}
      </ul>

      {saved && (
        <div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 border border-green-100 rounded-lg px-3 py-2">
          <CheckCircle2 size={14} />
          บันทึก peer picks เรียบร้อยแล้ว
        </div>
      )}

      <button
        type="button"
        onClick={handleSave}
        disabled={!ready || isPending}
        className="w-full py-2.5 bg-primary text-white font-bold rounded-xl text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-primary/80 transition-colors"
      >
        {isPending ? "กำลังบันทึก..." : ready ? "ยืนยัน Peer Picks" : `เลือกอีก ${targetCount - picks.size} คน`}
      </button>
    </div>
  );
}
