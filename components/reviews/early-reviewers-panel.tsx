"use client";

import { useState, useTransition } from "react";
import { ChevronDown, LogOut, Send } from "lucide-react";
import { openEarlyReview } from "@/app/performance-360/actions";

const TYPE_TH = { upward: "ประเมินหัวหน้า", downward: "ประเมินลูกทีม", peer: "เพื่อนร่วมงาน" } as const;

export type EarlyRow = {
  id: number;
  name: string;
  leaving_on: string;
  opened: boolean;
  emailed: boolean;
  done: number;
  total: number;
  /** Who the system set them to review, and the peer ids sent to the action. */
  reviews: { name: string; type: "upward" | "downward" | "peer"; done?: boolean }[];
  peers: number[];
};

/**
 * Inside the round's card: people leaving before the results. The system decides who each reviews
 * (HR line manager + reports + up to 4 peers); HR only presses open / send.
 */
export function EarlyReviewersPanel({ cycleId, rows, mailConnected }: { cycleId: string; rows: EarlyRow[]; mailConnected: boolean }) {
  if (!rows.length) return null;
  return (
    <div className="space-y-2 border-t border-border px-3 py-3">
      <p className="inline-flex items-center gap-1.5 text-xs font-bold">
        <LogOut size={13} className="text-orange-700" /> ประเมินก่อนออก ({rows.length} คน) — แจ้งลาออกใน ForeTeam ก่อนวันประกาศผล · ประเมินคนอื่นก่อนวันสุดท้าย ไม่ถูกประเมิน · คำตอบนับในรอบนี้
      </p>
      <ul className="space-y-1.5">
        {rows.map((r) => (
          <Row key={r.id} cycleId={cycleId} row={r} mailConnected={mailConnected} />
        ))}
      </ul>
    </div>
  );
}

function Row({ cycleId, row, mailConnected }: { cycleId: string; row: EarlyRow; mailConnected: boolean }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const needsMail = !row.emailed;
  const go = () => {
    if (!row.opened && !confirm(`เปิดให้ ${row.name} ประเมิน ${row.reviews.length} คน และส่งอีเมลแจ้งเลยไหม`)) return;
    start(async () => {
      const r = await openEarlyReview(cycleId, row.id, row.peers);
      setMsg(r.ok ? (r.emailed ? "ส่งอีเมลแล้ว" : "เปิดแล้ว") : (r.error ?? "ไม่สำเร็จ"));
    });
  };
  return (
    <li className="flex flex-wrap items-start gap-x-3 gap-y-1 rounded-lg bg-background px-3 py-2 text-xs">
      <span className="font-bold">{row.name}</span>
      <span className="text-text-secondary">วันสุดท้าย {row.leaving_on}</span>
      <details className="group min-w-0 flex-1 text-text-secondary">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-md border border-primary/30 bg-primary/5 px-2 py-0.5 font-bold text-primary hover:bg-primary/10">
          ประเมิน {row.reviews.length} คน
          <ChevronDown size={12} className="transition-transform group-open:rotate-180" />
        </summary>
        <ul className="mt-1.5 space-y-1 pl-1.5">
          {row.reviews.map((p) => (
            <li key={p.name + p.type} className="flex items-center gap-2 text-text-primary">
              <span className="w-24 shrink-0 text-[11px] text-text-secondary">{TYPE_TH[p.type]}</span>
              <span className="flex-1">{p.name}</span>
              {row.opened && (p.done ? <span className="text-[11px] font-bold text-green-700">ส่งแล้ว</span> : <span className="text-[11px] text-orange-700">ยังไม่ส่ง</span>)}
            </li>
          ))}
        </ul>
      </details>
      {row.opened && (
        <span className="rounded-full bg-green-50 px-2 py-0.5 font-bold text-green-700">
          ส่งแล้ว {row.done}/{row.total}
          {row.emailed ? "" : " · ยังไม่ได้ส่งอีเมล"}
        </span>
      )}
      {needsMail && (
        <button
          type="button"
          onClick={go}
          disabled={pending || !mailConnected || row.reviews.length === 0}
          className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 font-bold text-white disabled:opacity-50"
        >
          <Send size={11} /> {row.opened ? "ส่งอีเมลอีกครั้ง" : "เปิด + ส่งอีเมล"}
        </button>
      )}
      {msg && <span className="w-full text-[11px]">{msg}</span>}
    </li>
  );
}
