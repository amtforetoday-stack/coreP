"use client";

import { useState, useTransition } from "react";
import { CheckCircle2 } from "lucide-react";
import { saveManagerPeerPicks } from "@/app/reviews/actions";

type Peer = { id: number; name: string; job_title: string | null };

export function CurateClient({
  cycleId,
  subject,
  employeePicks,
  initialManagerPicks,
  curatorId,
  targetCount,
}: {
  cycleId: string;
  subject: { id: number; name: string; job_title: string | null };
  employeePicks: Peer[];
  initialManagerPicks: number[];
  curatorId: number;
  targetCount: number;
}) {
  const [picks, setPicks] = useState<Set<number>>(new Set(initialManagerPicks));
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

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
      await saveManagerPeerPicks(cycleId, subject.id, Array.from(picks));
      setSaved(true);
    });
  }

  const ready = picks.size === targetCount;

  return (
    <div className="bg-surface border border-border rounded-2xl p-5 space-y-4">
      <div>
        <h2 className="font-bold">{subject.name}</h2>
        {subject.job_title && (
          <p className="text-xs text-text-secondary">{subject.job_title}</p>
        )}
        <p className="text-xs text-text-secondary mt-1">
          เลือก {targetCount} คนจาก {employeePicks.length} picks ที่พนักงานเสนอ
          ({picks.size}/{targetCount})
        </p>
      </div>

      {employeePicks.length === 0 ? (
        <p className="text-xs text-text-secondary italic">พนักงานยังไม่ได้เลือก peer</p>
      ) : (
        <ul className="space-y-2">
          {employeePicks.map((peer) => {
            const selected = picks.has(peer.id);
            const disabled = !selected && picks.size >= targetCount;
            return (
              <li key={peer.id}>
                <button
                  type="button"
                  onClick={() => toggle(peer.id)}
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
                  <div className="w-7 h-7 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold shrink-0">
                    {peer.name[0].toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold truncate">{peer.name}</p>
                    {peer.job_title && (
                      <p className="text-[11px] text-text-secondary truncate">{peer.job_title}</p>
                    )}
                  </div>
                  {selected && <CheckCircle2 size={15} className="text-primary shrink-0" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {saved && (
        <div className="flex items-center gap-2 text-xs text-green-700 bg-green-50 border border-green-100 rounded-lg px-3 py-2">
          <CheckCircle2 size={12} />
          บันทึกแล้ว
        </div>
      )}

      <button
        type="button"
        onClick={handleSave}
        disabled={!ready || isPending}
        className="w-full py-2 bg-primary text-white font-bold rounded-xl text-sm disabled:opacity-50 hover:bg-primary/80 transition-colors"
      >
        {isPending ? "กำลังบันทึก..." : ready ? "ยืนยัน Peer Curation" : `เลือกอีก ${targetCount - picks.size} คน`}
      </button>
    </div>
  );
}
