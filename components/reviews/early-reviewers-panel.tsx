"use client";

import { useState, useTransition } from "react";
import { LogOut, Send } from "lucide-react";
import { openEarlyReview } from "@/app/performance-360/actions";

export type EarlyRow = {
  id: number;
  name: string;
  leaving_on: string;
  opened: boolean;
  emailed: boolean;
  done: number;
  total: number;
  /** Who the system set them to review (names), and the peer ids sent to the action. */
  reviews: string[];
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
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-background px-3 py-2 text-xs">
      <span className="font-bold">{row.name}</span>
      <span className="text-text-secondary">วันสุดท้าย {row.leaving_on}</span>
      <span className="min-w-0 flex-1 truncate text-text-secondary" title={row.reviews.join(", ")}>
        ประเมิน {row.reviews.length} คน
      </span>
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
