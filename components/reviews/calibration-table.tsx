"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { ExternalLink, RotateCcw, Save } from "lucide-react";
import { saveCalibration } from "@/app/performance-360/actions";
import { SCORE_SOURCE_TH, type ReviewType } from "@/lib/review-constants";

export type CalibrationRow = {
  id: number;
  name: string;
  team: string;
  title: string;
  level: string;
  supervisor: string;
  raw: number | null;
  final: number | null;
  calibrated: boolean;
  reason: string | null;
  by: string | null;
  perType: Partial<Record<ReviewType, number>>;
  submitted: Partial<Record<ReviewType, number>>;
};

const TYPES: ReviewType[] = ["downward", "peer", "upward", "self"];
const f2 = (x: number | null | undefined) => (x == null ? "—" : x.toFixed(2));

export function CalibrationTable({ cycleId, rows, canEdit }: { cycleId: string; rows: CalibrationRow[]; canEdit: boolean }) {
  const teams = useMemo(() => [...new Set(rows.map((r) => r.team))], [rows]);
  const [team, setTeam] = useState<string>("all");
  const [onlyChanged, setOnlyChanged] = useState(false);
  const shown = rows.filter((r) => (team === "all" || r.team === team) && (!onlyChanged || r.calibrated));

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-surface">
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
        <select value={team} onChange={(e) => setTeam(e.target.value)} className="rounded-lg border border-border bg-background px-2 py-1.5 text-xs">
          <option value="all">ทุกทีม ({rows.length})</option>
          {teams.map((t) => (
            <option key={t} value={t}>
              {t} ({rows.filter((r) => r.team === t).length})
            </option>
          ))}
        </select>
        <label className="inline-flex items-center gap-1.5 text-xs">
          <input type="checkbox" checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} /> เฉพาะคนที่ปรับแล้ว
        </label>
        <span className="ml-auto text-[11px] text-text-secondary">หัวหน้า 60% · ลูกน้อง+เพื่อน 30% · ตัวเอง 10%</span>
      </div>
      <ul className="divide-y divide-border">
        {shown.map((r) => (
          <Row key={r.id} cycleId={cycleId} row={r} canEdit={canEdit} />
        ))}
        {shown.length === 0 && <li className="p-6 text-center text-sm text-text-secondary">ไม่มีรายชื่อ</li>}
      </ul>
    </div>
  );
}

function Row({ cycleId, row, canEdit }: { cycleId: string; row: CalibrationRow; canEdit: boolean }) {
  const [score, setScore] = useState(row.calibrated ? f2(row.final) : "");
  const [reason, setReason] = useState(row.reason ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const dirty = (row.calibrated ? f2(row.final) : "") !== score || (row.reason ?? "") !== reason;

  const save = (clear = false) =>
    start(async () => {
      setErr(null);
      setSaved(false);
      const n = clear || score.trim() === "" ? null : Number(score);
      if (n != null && Number.isNaN(n)) return setErr("ใส่ตัวเลข 1.00–5.00");
      const r = await saveCalibration(cycleId, row.id, n, reason);
      if (!r.ok) return setErr(r.error ?? "บันทึกไม่สำเร็จ");
      if (clear || n == null) {
        setScore("");
        setReason("");
      }
      setSaved(true);
    });

  const delta = row.calibrated && row.raw != null && row.final != null ? row.final - row.raw : null;

  return (
    <li className={`grid gap-3 p-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.6fr)] ${row.calibrated ? "bg-primary/[0.03]" : ""}`}>
      <div className="min-w-0">
        <Link href={`/performance-360/summary/${cycleId}?subject=${row.id}`} className="inline-flex items-center gap-1 text-sm font-bold hover:text-primary">
          {row.name} <ExternalLink size={11} className="text-text-secondary" />
        </Link>
        <p className="truncate text-[11px] text-text-secondary">
          {row.title || "—"} · {row.team} · {row.level}
        </p>
        <p className="truncate text-[11px] text-text-secondary">หัวหน้า: {row.supervisor}</p>
      </div>
      <div className="text-[11px]">
        <div className="flex items-baseline gap-2">
          <span className="text-text-secondary">คำนวณได้</span>
          <span className="text-base font-bold tabular-nums">{f2(row.raw)}</span>
          {delta != null && (
            <span className={`font-bold tabular-nums ${delta > 0 ? "text-green-700" : delta < 0 ? "text-red-600" : "text-text-secondary"}`}>
              → {f2(row.final)} ({delta > 0 ? "+" : ""}
              {delta.toFixed(2)})
            </span>
          )}
        </div>
        <p className="text-text-secondary">
          {TYPES.filter((t) => row.perType[t] != null || row.submitted[t]).map((t) => `${SCORE_SOURCE_TH[t]} ${f2(row.perType[t])} (${row.submitted[t] ?? 0})`).join(" · ") || "—"}
        </p>
      </div>
      <div className="space-y-1.5">
        {canEdit ? (
          <>
            <div className="flex gap-2">
              <input
                value={score}
                onChange={(e) => setScore(e.target.value)}
                inputMode="decimal"
                placeholder={`คะแนนสุดท้าย (เว้นว่าง = ${f2(row.raw)})`}
                className="w-44 rounded-lg border border-border bg-background px-2 py-1.5 text-xs tabular-nums"
              />
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="เหตุผลที่ปรับ (จากที่ประชุม)"
                className="min-w-0 flex-1 rounded-lg border border-border bg-background px-2 py-1.5 text-xs"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pending || !dirty}
                onClick={() => save()}
                className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-[11px] font-bold text-white disabled:opacity-40"
              >
                <Save size={11} /> บันทึก
              </button>
              {row.calibrated && (
                <button type="button" disabled={pending} onClick={() => save(true)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold text-text-secondary hover:bg-primary/10">
                  <RotateCcw size={11} /> กลับไปใช้คะแนนที่คำนวณได้
                </button>
              )}
              {saved && <span className="text-[11px] text-green-700">บันทึกแล้ว</span>}
              {err && <span className="text-[11px] text-red-600">{err}</span>}
            </div>
          </>
        ) : row.calibrated ? (
          <p className="text-[11px]">
            <strong>เหตุผล:</strong> {row.reason} <span className="text-text-secondary">· {row.by}</span>
          </p>
        ) : (
          <p className="text-[11px] text-text-secondary">ใช้คะแนนที่คำนวณได้</p>
        )}
      </div>
    </li>
  );
}
