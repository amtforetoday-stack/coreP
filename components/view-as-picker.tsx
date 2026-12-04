"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eye, X } from "lucide-react";
import { setViewAsAction } from "@/lib/demo-actions";

export type ViewAsPerson = { id: number; name: string; teamId: string; teamName: string; role: string };

const ROLE_TH: Record<string, string> = { employee: "พนักงาน", supervisor: "หัวหน้าทีม", executive: "ผู้บริหาร", admin: "Admin" };

/** Admin/executive: pick a team, then a person, and see the site as them. */
export function ViewAsPicker({ people, teams, current }: {
  people: ViewAsPerson[];
  teams: { id: string; name: string }[];
  current: { id: number; name: string; role: string } | null;
}) {
  const [open, setOpen] = useState(false);
  const [team, setTeam] = useState<string>("all");
  const [person, setPerson] = useState<number | "">("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const list = useMemo(() => people.filter((p) => team === "all" || p.teamId === team), [people, team]);

  function go(id: number | null) {
    start(async () => {
      await setViewAsAction(id);
      setOpen(false);
      router.push("/my-performance");
      router.refresh();
    });
  }

  const sel = "h-9 w-full rounded-lg border border-[#e5e1dc] bg-white px-2 text-sm text-[#1f1d1a]";
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium"
        style={current ? { background: "#fef3c7", color: "#92400e" } : { background: "rgba(255,255,255,.16)", color: "#fff" }}
        title="ดูระบบในมุมมองของทีม / คนอื่น"
      >
        <Eye className="h-3.5 w-3.5" />
        {current ? `ดูแบบ: ${current.name} · ${ROLE_TH[current.role] ?? current.role}` : "ดูแบบคนอื่น"}
      </button>
      {current && (
        <button type="button" onClick={() => go(null)} disabled={pending} className="ml-1 inline-flex items-center rounded-full px-2 py-1.5 text-xs" style={{ background: "#fff", color: "#92400e" }} title="กลับเป็นตัวเอง">
          <X className="h-3.5 w-3.5" />
        </button>
      )}
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 space-y-3 rounded-xl border border-[#e5e1dc] bg-white p-4 text-[#1f1d1a] shadow-xl">
          <p className="text-xs text-[#6b6660]">เลือกทีม แล้วเลือกคน — ระบบจะแสดงเมนู สิทธิ์ และข้อมูลแบบที่คนนั้นเห็น</p>
          <label className="block space-y-1">
            <span className="text-[11px] text-[#6b6660]">ทีม</span>
            <select value={team} onChange={(e) => { setTeam(e.target.value); setPerson(""); }} className={sel}>
              <option value="all">ทุกทีม</option>
              {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] text-[#6b6660]">ชื่อ ({list.length} คน)</span>
            <select value={person} onChange={(e) => setPerson(e.target.value ? Number(e.target.value) : "")} className={sel}>
              <option value="">— เลือกคน —</option>
              {list.map((p) => <option key={p.id} value={p.id}>{p.name} · {ROLE_TH[p.role] ?? p.role}{team === "all" ? ` · ${p.teamName}` : ""}</option>)}
            </select>
          </label>
          <div className="flex gap-2">
            <button type="button" disabled={!person || pending} onClick={() => person && go(person)} className="flex-1 rounded-full px-3 py-2 text-sm font-medium text-white disabled:opacity-50" style={{ background: "linear-gradient(90deg,#ff582d,#fe6d00)" }}>
              {pending ? "กำลังสลับ…" : "ดูแบบคนนี้"}
            </button>
            {current && (
              <button type="button" disabled={pending} onClick={() => go(null)} className="rounded-full border border-[#e5e1dc] px-3 py-2 text-sm">กลับเป็นตัวเอง</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
