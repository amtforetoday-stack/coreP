"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eye, X } from "lucide-react";
import { setViewAsAction } from "@/lib/demo-actions";

export type ViewAsPerson = { id: number; name: string; teamId: string; teamName: string; role: string; hireDate: string | null };

const ROLE_TH: Record<string, string> = { employee: "พนักงาน", supervisor: "หัวหน้าทีม", executive: "ผู้บริหาร", admin: "Admin" };

/**
 * Admin/executive: pick a team and see the site as that team sees it (owner 2026-12-04: "เลือกแค่ทีมพอ").
 * The view uses one team member — a regular member (not the lead) first, by name — so menus, rights and
 * KPI are that team's.
 */
export function representativeOf(people: ViewAsPerson[], teamId: string): ViewAsPerson | null {
  // Longest-serving team member (earliest HR hire date); unknown hire dates go last.
  const members = people.filter((p) => p.teamId === teamId)
    .sort((a, b) => (a.hireDate ?? "9999").localeCompare(b.hireDate ?? "9999") || a.name.localeCompare(b.name, "th"));
  return members.find((p) => p.role === "employee") ?? members[0] ?? null;
}

export function ViewAsPicker({ people, teams, current }: {
  people: ViewAsPerson[];
  teams: { id: string; name: string }[];
  current: { id: number; name: string; role: string; teamName: string | null } | null;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const counts = useMemo(() => new Map(teams.map((t) => [t.id, people.filter((p) => p.teamId === t.id).length])), [people, teams]);

  function go(id: number | null) {
    start(async () => {
      await setViewAsAction(id);
      setOpen(false);
      router.push("/my-performance");
      router.refresh();
    });
  }

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium"
        style={current ? { background: "#fef3c7", color: "#92400e" } : { background: "rgba(255,255,255,.16)", color: "#fff" }}
        title="ดูระบบในมุมมองของทีมอื่น"
      >
        <Eye className="h-3.5 w-3.5" />
        {current ? `ดูแบบทีม: ${current.teamName ?? current.name}` : "ดูแบบทีมอื่น"}
      </button>
      {current && (
        <button type="button" onClick={() => go(null)} disabled={pending} className="ml-1 inline-flex items-center rounded-full px-2 py-1.5 text-xs" style={{ background: "#fff", color: "#92400e" }} title="กลับเป็นตัวเอง">
          <X className="h-3.5 w-3.5" />
        </button>
      )}
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-72 rounded-xl border border-[#e5e1dc] bg-white p-3 text-[#1f1d1a] shadow-xl">
          <p className="mb-2 px-1 text-xs text-[#6b6660]">เลือกทีม — ระบบจะแสดงเมนู สิทธิ์ และ KPI แบบที่ทีมนั้นเห็น{current ? ` · ตอนนี้: ${current.name} (${ROLE_TH[current.role] ?? current.role})` : ""}</p>
          <div className="max-h-80 space-y-1 overflow-y-auto">
            {teams.map((t) => {
              const rep = representativeOf(people, t.id);
              const active = current?.teamName === t.name;
              return (
                <button
                  key={t.id}
                  type="button"
                  disabled={!rep || pending}
                  onClick={() => rep && go(rep.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-[#fff4ec] disabled:opacity-50 ${active ? "bg-[#fff4ec] font-medium text-[#c85200]" : ""}`}
                >
                  <span>{t.name}</span>
                  <span className="text-[11px] text-[#6b6660]">{counts.get(t.id) ?? 0} คน</span>
                </button>
              );
            })}
          </div>
          {current && (
            <button type="button" disabled={pending} onClick={() => go(null)} className="mt-2 w-full rounded-full border border-[#e5e1dc] px-3 py-2 text-sm">กลับเป็นตัวเอง</button>
          )}
          {pending && <p className="mt-2 text-center text-xs text-[#6b6660]">กำลังสลับ…</p>}
        </div>
      )}
    </div>
  );
}
