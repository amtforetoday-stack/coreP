import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getSql } from "@/lib/pg";
import {
  createCycleAction,
  activateCycleAction,
  advancePhaseAction,
  closeCycleAction,
  deleteCycleAction,
} from "./actions";
import type { ReviewCycleRow } from "@/lib/review-db";
import { CalendarClock, ChevronRight, PlusCircle, Trash2 } from "lucide-react";

export const metadata = { title: "Manage Review Cycles · Admin" };

const PHASE_LABEL: Record<string, string> = {
  peer_pick: "Peer Pick",
  peer_curate: "Manager Curate",
  in_review: "In Review",
};

const NEXT_PHASE: Record<string, string> = {
  peer_pick: "→ Manager Curate",
  peer_curate: "→ In Review",
};

async function getCycles() {
  const sql = getSql();
  return sql<ReviewCycleRow[]>`
    SELECT id, name, status, phase, probation_cutoff_date::text,
           start_date::text, end_date::text, notes
    FROM review_cycles
    ORDER BY created_at DESC
  `;
}

export default async function AdminCyclesPage() {
  const session = await getSession();
  if (!session || session.role !== "admin") redirect("/");

  const cycles = await getCycles();

  return (
    <div className="space-y-8 max-w-3xl mx-auto w-full">
      <header>
        <h1 className="font-display text-2xl font-medium tracking-tight mb-1">
          จัดการ Review Cycles
        </h1>
        <p className="text-sm text-text-secondary">
          สร้างและ manage รอบการประเมิน 360° — Admin only
        </p>
      </header>

      {/* Existing cycles */}
      {cycles.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-widest text-text-secondary">
            รอบทั้งหมด ({cycles.length})
          </h2>
          <ul className="space-y-3">
            {cycles.map((c) => (
              <li key={c.id} className="bg-surface border border-border rounded-2xl p-5 space-y-3">
                <div className="flex items-start gap-3 flex-wrap">
                  <CalendarClock size={16} className="text-primary mt-0.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm">{c.name}</p>
                    <p className="text-xs text-text-secondary">
                      {c.start_date} → {c.end_date}
                      {c.probation_cutoff_date && ` · cutoff: ${c.probation_cutoff_date}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                      c.status === "active" ? "bg-green-100 text-green-700" :
                      c.status === "closed" ? "bg-gray-100 text-gray-500" :
                      "bg-orange-100 text-orange-700"
                    }`}>
                      {c.status}
                    </span>
                    {c.phase && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                        {PHASE_LABEL[c.phase] ?? c.phase}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex gap-2 flex-wrap">
                  {c.status === "draft" && (
                    <>
                      <form action={activateCycleAction}>
                        <input type="hidden" name="id" value={c.id} />
                        <button
                          type="submit"
                          className="text-xs font-bold bg-primary text-white px-3 py-1.5 rounded-lg hover:bg-primary/80 flex items-center gap-1"
                        >
                          <ChevronRight size={12} />
                          เปิด Cycle (Peer Pick)
                        </button>
                      </form>
                      <form action={deleteCycleAction}>
                        <input type="hidden" name="id" value={c.id} />
                        <button
                          type="submit"
                          className="text-xs font-bold text-danger px-3 py-1.5 rounded-lg hover:bg-danger/10 flex items-center gap-1"
                        >
                          <Trash2 size={12} />
                          ลบ
                        </button>
                      </form>
                    </>
                  )}

                  {c.status === "active" && c.phase && NEXT_PHASE[c.phase] && (
                    <form action={advancePhaseAction}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="phase" value={c.phase} />
                      <button
                        type="submit"
                        className="text-xs font-bold bg-primary text-white px-3 py-1.5 rounded-lg hover:bg-primary/80 flex items-center gap-1"
                      >
                        <ChevronRight size={12} />
                        {NEXT_PHASE[c.phase]}
                      </button>
                    </form>
                  )}

                  {c.status === "active" && (
                    <form action={closeCycleAction}>
                      <input type="hidden" name="id" value={c.id} />
                      <button
                        type="submit"
                        className="text-xs font-bold text-text-secondary px-3 py-1.5 rounded-lg hover:bg-background border border-border flex items-center gap-1"
                      >
                        ปิด Cycle
                      </button>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Create new cycle */}
      <section className="bg-surface border border-border rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <PlusCircle size={16} className="text-primary" />
          <h2 className="font-bold text-sm">สร้าง Cycle ใหม่</h2>
        </div>

        <form action={createCycleAction} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">
                ชื่อ Cycle *
              </label>
              <input
                name="name"
                required
                placeholder="เช่น H1/2026 · Performance 360"
                className="w-full border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 bg-background"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">
                วันเริ่ม *
              </label>
              <input
                type="date"
                name="start_date"
                required
                className="w-full border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 bg-background"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">
                วันสิ้นสุด *
              </label>
              <input
                type="date"
                name="end_date"
                required
                className="w-full border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 bg-background"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">
                Probation cutoff (optional)
              </label>
              <input
                type="date"
                name="probation_cutoff_date"
                className="w-full border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 bg-background"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">
                หมายเหตุ
              </label>
              <input
                name="notes"
                placeholder="optional"
                className="w-full border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 bg-background"
              />
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 bg-primary text-white font-bold px-5 py-2.5 rounded-xl hover:bg-primary/80 text-sm"
          >
            <PlusCircle size={14} />
            สร้าง Cycle (Draft)
          </button>
        </form>
      </section>
    </div>
  );
}
