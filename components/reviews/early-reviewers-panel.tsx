"use client";

import { useState, useTransition } from "react";
import { LogOut, Send } from "lucide-react";
import { openEarlyReview } from "@/app/performance-360/actions";

export type EarlyRow = {
  id: number;
  name: string;
  leaving_on: string;
  opened: boolean;
  done: number;
  total: number;
  upward: { id: number; name: string }[];
  downward: { id: number; name: string }[];
  peers: number[];
};

/** HR: people leaving before the results — check who each reviews, then open the forms + e-mail. */
export function EarlyReviewersPanel({
  cycleId,
  cycleName,
  rows,
  pool,
  max,
  mailConnected,
}: {
  cycleId: string;
  cycleName: string;
  rows: EarlyRow[];
  pool: { id: number; name: string }[];
  max: number;
  mailConnected: boolean;
}) {
  if (!rows.length) return null;
  return (
    <section className="space-y-3 rounded-2xl border border-orange-200 bg-orange-50/50 p-5">
      <div>
        <p className="inline-flex items-center gap-1.5 text-sm font-bold">
          <LogOut size={15} className="text-orange-700" /> คนที่จะออกก่อนประกาศผล · รอบ {cycleName}
        </p>
        <p className="mt-1 text-xs text-text-secondary">
          จาก ForeTeam (แจ้งลาออกแล้ว) · ให้ประเมินคนอื่นก่อนวันทำงานสุดท้าย และไม่ถูกประเมินในรอบนี้ · คนที่ยังไม่ผ่านโปร / intern / ไม่ใช่อีเมลบริษัท ไม่อยู่ในรายการนี้
        </p>
      </div>
      {rows.map((r) => (
        <Row key={r.id} cycleId={cycleId} row={r} pool={pool} max={max} mailConnected={mailConnected} />
      ))}
    </section>
  );
}

function Row({ cycleId, row, pool, max, mailConnected }: { cycleId: string; row: EarlyRow; pool: { id: number; name: string }[]; max: number; mailConnected: boolean }) {
  const [peers, setPeers] = useState<number[]>(row.peers);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fixed = new Set([...row.upward, ...row.downward].map((p) => p.id));
  const toggle = (id: number) => setPeers((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= max ? p : [...p, id]));
  const total = row.upward.length + row.downward.length + peers.length;

  const open = () => {
    if (!row.opened && !confirm(`เปิดให้ ${row.name} ประเมิน ${total} แบบ และส่งอีเมลแจ้งเลยไหม`)) return;
    start(async () => {
      const r = await openEarlyReview(cycleId, row.id, peers);
      setMsg(r.ok ? `เปิดแล้ว ${r.forms} แบบ${r.emailed ? " · ส่งอีเมลแล้ว" : ""}` : (r.error ?? "ไม่สำเร็จ"));
    });
  };

  return (
    <div className="space-y-2 rounded-xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-1 text-sm font-bold">{row.name}</p>
        <span className="text-xs text-text-secondary">วันสุดท้าย {row.leaving_on}</span>
        {row.opened && (
          <span className="rounded-full bg-green-50 px-2 py-0.5 text-[11px] font-bold text-green-700">
            เปิดแล้ว · ส่ง {row.done}/{row.total}
          </span>
        )}
      </div>
      <p className="text-xs">
        <strong>หัวหน้า (ประเมินหัวหน้า):</strong> {row.upward.map((p) => p.name).join(", ") || "— (หัวหน้าไม่ถูกประเมินในรอบนี้)"}
      </p>
      {row.downward.length > 0 && (
        <p className="text-xs">
          <strong>ลูกทีม:</strong> {row.downward.map((p) => p.name).join(", ")}
        </p>
      )}
      <div>
        <p className="mb-1 text-xs font-bold">
          เพื่อนร่วมงาน ({peers.length}/{max})
        </p>
        <div className="flex max-h-40 flex-wrap gap-1.5 overflow-auto">
          {pool
            .filter((p) => p.id !== row.id && !fixed.has(p.id))
            .sort((a, b) => Number(peers.includes(b.id)) - Number(peers.includes(a.id)) || a.name.localeCompare(b.name, "th"))
            .map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => toggle(p.id)}
                className={`rounded-full border px-2.5 py-1 text-xs ${peers.includes(p.id) ? "border-primary bg-primary/10 font-bold text-primary" : "border-border hover:border-primary/40"}`}
              >
                {p.name}
              </button>
            ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={open}
          disabled={pending || !mailConnected || total === 0}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
        >
          <Send size={12} />
          {row.opened ? "บันทึกรายชื่อ" : `เปิดให้ประเมิน ${total} แบบ + ส่งอีเมล`}
        </button>
        {!mailConnected && <span className="text-xs text-orange-700">ยังไม่ได้เชื่อมอีเมลผู้ส่ง</span>}
        {msg && <span className="text-xs">{msg}</span>}
      </div>
    </div>
  );
}
