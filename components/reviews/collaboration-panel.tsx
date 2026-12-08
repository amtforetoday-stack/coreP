"use client";

import { useState, useTransition, type ChangeEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Network,
  Trash2,
  Upload,
} from "lucide-react";
import {
  bulkUpsertCollaborationPairs,
  clearCollaborationPairs,
  type CollaborationItem,
} from "@/app/performance-360/actions";
import { parseCsvToObjects } from "@/lib/csv";

export type CollaborationSummary = {
  /** total stored pairs */
  pairCount: number;
  /** distinct people who appear on either side (= will be auto-matched) */
  coveredCount: number;
  /** total eligible headcount, for a "X of Y covered" readout */
  totalPeople: number;
};

type UploadRow = CollaborationItem & { index: number; error: string | null };

export function AdminCollaborationPanel({
  summary,
}: {
  summary: CollaborationSummary;
}) {
  const [rows, setRows] = useState<UploadRow[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setErr(null);
    setMsg(null);
    setRows(null);
    try {
      const text = await file.text();
      const { headers, rows: parsed } = parseCsvToObjects(text);
      const required = ["person_email", "collaborator_email", "score"];
      const missing = required.filter((r) => !headers.includes(r));
      if (missing.length > 0) {
        setErr(`Missing column(s): ${missing.join(", ")}. Download the template.`);
        return;
      }
      const validated: UploadRow[] = parsed.map((r, i) => {
        const person_email = (r["person_email"] ?? "").trim().toLowerCase();
        const collaborator_email = (r["collaborator_email"] ?? "").trim().toLowerCase();
        const scoreRaw = (r["score"] ?? "").trim();
        const score = scoreRaw === "" ? 0 : Number(scoreRaw);
        let error: string | null = null;
        if (!person_email || !collaborator_email) error = "email ว่าง";
        else if (person_email === collaborator_email) error = "คู่ตัวเอง";
        else if (!Number.isFinite(score)) error = "score ไม่ใช่ตัวเลข";
        return { index: i, person_email, collaborator_email, score, error };
      });
      if (validated.length === 0) {
        setErr("CSV ว่าง");
        return;
      }
      setRows(validated);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "อ่านไฟล์ไม่ได้");
    } finally {
      event.target.value = "";
    }
  }

  function confirmImport() {
    if (!rows) return;
    const valid = rows.filter((r) => !r.error);
    if (valid.length === 0) {
      setErr("ไม่มีแถวที่ import ได้");
      return;
    }
    startTransition(async () => {
      try {
        setErr(null);
        const result = await bulkUpsertCollaborationPairs(
          valid.map(({ person_email, collaborator_email, score }) => ({
            person_email,
            collaborator_email,
            score,
          })),
        );
        setMsg(
          `Import ${result.upserted} คู่ · ข้าม ${result.skipped + (rows.length - valid.length)} (email ไม่พบ/ผิด)`,
        );
        setRows(null);
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Import ล้มเหลว");
      }
    });
  }

  function handleClear() {
    startTransition(async () => {
      try {
        setErr(null);
        const r = await clearCollaborationPairs();
        setMsg(`ลบข้อมูลทั้งหมด ${r.deleted} คู่`);
      } catch (e) {
        setErr(e instanceof Error ? e.message : "ลบไม่ได้");
      }
    });
  }

  const validCount = rows?.filter((r) => !r.error).length ?? 0;
  const invalidCount = rows?.filter((r) => r.error).length ?? 0;

  return (
    <div className="bg-surface border border-border rounded-2xl p-6 space-y-5">
      <div className="flex items-center gap-2">
        <Network size={18} className="text-primary" />
        <h2 className="font-bold text-lg">Collaboration data</h2>
        <span className="text-[10px] font-bold uppercase tracking-wider text-primary bg-primary/10 px-2 py-0.5 rounded-full ml-auto">
          Admin
        </span>
      </div>
      <p className="text-xs text-text-secondary leading-relaxed">
        คู่คนที่ทำงานร่วมกัน + คะแนน (ยิ่งสูง = ยิ่งบ่อย). ระบบใช้จับ <strong>peer
        auto-match</strong> — คนที่มีข้อมูลจะถูกจับให้ประเมิน top collaborators
        อัตโนมัติ ข้ามขั้นเลือกมือ · คนที่ไม่มีข้อมูลใช้การเลือกมือแบบเดิม.
      </p>

      <div className="grid grid-cols-3 gap-3">
        <Stat label="คู่ทั้งหมด" value={summary.pairCount} />
        <Stat label="คนที่ครอบคลุม" value={summary.coveredCount} />
        <Stat label="จากทั้งหมด" value={summary.totalPeople} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <a
          href="/performance-360/admin/collaboration-template"
          download
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-background hover:bg-surface text-xs font-bold"
        >
          <Download size={13} />
          Download template
        </a>
        <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-white text-xs font-bold cursor-pointer hover:opacity-90">
          <Upload size={13} />
          Upload CSV
          <input type="file" accept=".csv,text/csv" onChange={handleFile} className="sr-only" />
        </label>
        {summary.pairCount > 0 && (
          <button
            type="button"
            onClick={handleClear}
            disabled={pending}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-background hover:bg-red-50 hover:text-red-600 text-xs font-bold disabled:opacity-60 ml-auto"
          >
            <Trash2 size={13} />
            ลบทั้งหมด
          </button>
        )}
      </div>

      {err && (
        <p className="text-sm font-medium text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
          {err}
        </p>
      )}
      {msg && (
        <p className="text-sm font-medium text-green-700 bg-green-50 border border-green-100 rounded-lg px-3 py-2">
          {msg}
        </p>
      )}

      {rows && (
        <div className="border border-border rounded-xl bg-background overflow-hidden">
          <div className="p-3 border-b border-border flex items-center gap-2">
            <p className="text-xs font-bold flex-1">
              Preview · <span className="text-green-700">{validCount}</span> valid
              {invalidCount > 0 && (
                <>
                  {" · "}
                  <span className="text-red-600">{invalidCount}</span> ผิด
                </>
              )}
              {" · "}
              {rows.length} total
            </p>
            <button
              type="button"
              onClick={() => setRows(null)}
              className="text-xs font-medium text-text-secondary hover:text-foreground px-2 py-1"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirmImport}
              disabled={pending || validCount === 0}
              className="inline-flex items-center gap-1.5 bg-primary text-white font-bold py-1.5 px-3 rounded-lg hover:opacity-90 disabled:opacity-60 text-xs"
            >
              <CheckCircle2 size={12} />
              {pending ? "Importing…" : `Import ${validCount}`}
            </button>
          </div>
          <ul className="divide-y divide-border max-h-[360px] overflow-y-auto">
            {rows.slice(0, 200).map((r) => (
              <li
                key={r.index}
                className={`flex items-center gap-2 p-2.5 text-xs ${r.error ? "bg-red-50/60" : ""}`}
              >
                {r.error ? (
                  <AlertTriangle size={11} className="text-red-600 shrink-0" />
                ) : (
                  <CheckCircle2 size={11} className="text-green-600 shrink-0" />
                )}
                <span className="truncate flex-1">
                  {r.person_email} ↔ {r.collaborator_email}
                </span>
                <span className="tabular-nums text-text-secondary shrink-0">{r.score}</span>
                {r.error && (
                  <span className="text-[10px] font-bold text-red-700 shrink-0">{r.error}</span>
                )}
              </li>
            ))}
          </ul>
          {rows.length > 200 && (
            <p className="p-2 text-[10px] text-text-secondary text-center border-t border-border">
              แสดง 200 แถวแรกจาก {rows.length} · import ครบทุกแถวที่ valid
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-background border border-border rounded-md p-3">
      <p className="text-[11px] text-text-secondary">{label}</p>
      <p className="text-2xl font-bold tabular-nums">{value}</p>
    </div>
  );
}
