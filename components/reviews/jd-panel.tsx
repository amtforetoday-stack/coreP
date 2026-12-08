"use client";

import { useState, useTransition, type ChangeEvent } from "react";
import { AlertTriangle, BookOpen, CheckCircle2, Download, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { bulkUpsertJobDescriptions, deleteJobDescription, upsertJobDescription, type BulkJDItem } from "@/app/performance-360/actions";
import { parseCsvToObjects } from "@/lib/csv";

export type JDRow = {
  id: string;
  job_title: string;
  description: string;
  responsibilities: string;
  requirements: string;
  updated_at: string;
};

type UploadRow = BulkJDItem & { index: number; error: string | null };

const INPUT = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm";

/**
 * Job descriptions per job title — the context the AI comment check compares a reviewer's
 * justification against. (Core P has no org level, so one JD per title.)
 */
export function JdPanel({ jds, titles, aiEnabled }: { jds: JDRow[]; titles: { title: string; count: number }[]; aiEnabled: boolean }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [rows, setRows] = useState<UploadRow[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const covered = new Set(jds.map((j) => j.job_title.toLowerCase()));
  const missing = titles.filter((t) => !covered.has(t.title.toLowerCase()));

  function act(fn: () => Promise<unknown>, done?: string) {
    startTransition(async () => {
      try {
        setErr(null);
        await fn();
        if (done) setMsg(done);
        setEditing(null);
      } catch (e) {
        setErr(e instanceof Error ? e.message : "ไม่สำเร็จ");
      }
    });
  }

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErr(null);
    setMsg(null);
    const { headers, rows: parsed } = parseCsvToObjects(await file.text());
    const miss = ["job_title", "description"].filter((h) => !headers.includes(h));
    if (miss.length) {
      setErr(`ไม่มีคอลัมน์ ${miss.join(", ")} — ดาวน์โหลด template`);
      return;
    }
    setRows(
      parsed.map((r, i) => ({
        index: i,
        job_title: r.job_title ?? "",
        description: r.description ?? "",
        responsibilities: r.responsibilities ?? "",
        requirements: r.requirements ?? "",
        error: !r.job_title ? "ไม่มีชื่อตำแหน่ง" : !r.description ? "ไม่มีคำอธิบาย" : null,
      })),
    );
  }

  return (
    <div className="space-y-5 rounded-2xl border border-border bg-surface p-6">
      <div className="flex items-center gap-2">
        <BookOpen size={18} className="text-primary" />
        <h2 className="text-lg font-bold">Job descriptions</h2>
      </div>
      <p className="text-xs leading-relaxed text-text-secondary">
        คำอธิบายงานต่อตำแหน่ง — ใช้เป็นบริบทให้ AI ตรวจว่าคำอธิบายของผู้ประเมินสมกับคะแนนไหม.
        {!aiEnabled && <strong className="text-amber-700"> ตอนนี้ยังไม่ได้ตั้งค่า AI (ANTHROPIC_API_KEY) — เก็บ JD ไว้ก่อนได้</strong>}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setEditing("new")} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-white hover:opacity-90">
          <Plus size={13} /> เพิ่ม JD
        </button>
        <a href="/performance-360/admin/jd-template" download className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-bold hover:bg-surface-muted">
          <Download size={13} /> Download template
        </a>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-bold hover:bg-surface-muted">
          <Upload size={13} /> Upload CSV
          <input type="file" accept=".csv,text/csv" onChange={handleFile} className="sr-only" />
        </label>
      </div>

      {msg && <p className="rounded-lg border border-green-100 bg-green-50 px-3 py-2 text-sm font-medium text-green-700">{msg}</p>}
      {err && <p className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm font-medium text-red-600">{err}</p>}

      {rows && (
        <div className="overflow-hidden rounded-xl border border-border bg-background">
          <div className="flex items-center gap-2 border-b border-border p-3">
            <p className="flex-1 text-xs font-bold">
              Preview · {rows.filter((r) => !r.error).length} ใช้ได้ · {rows.filter((r) => r.error).length} ผิด
            </p>
            <button type="button" onClick={() => setRows(null)} className="px-2 py-1 text-xs text-text-secondary">ยกเลิก</button>
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                act(async () => {
                  const r = await bulkUpsertJobDescriptions(rows.filter((x) => !x.error));
                  setRows(null);
                  setMsg(`บันทึก ${r.upserted} ตำแหน่ง · ข้าม ${r.skipped}`);
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
            >
              <CheckCircle2 size={12} /> นำเข้า
            </button>
          </div>
          <ul className="max-h-[300px] divide-y divide-border overflow-y-auto">
            {rows.map((r) => (
              <li key={r.index} className={`flex items-center gap-2 p-2.5 text-xs ${r.error ? "bg-red-50/60" : ""}`}>
                {r.error ? <AlertTriangle size={11} className="text-red-600" /> : <CheckCircle2 size={11} className="text-green-600" />}
                <span className="flex-1 truncate font-bold">{r.job_title || "—"}</span>
                <span className="max-w-[50%] truncate text-text-secondary">{r.description}</span>
                {r.error && <span className="text-[10px] font-bold text-red-700">{r.error}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {editing === "new" && <JdEditor titles={titles.map((t) => t.title)} pending={pending} onCancel={() => setEditing(null)} onSave={(fd) => act(() => upsertJobDescription(fd), "บันทึก JD แล้ว")} />}

      <ul className="space-y-2">
        {jds.map((j) =>
          editing === j.id ? (
            <li key={j.id}>
              <JdEditor jd={j} titles={titles.map((t) => t.title)} pending={pending} onCancel={() => setEditing(null)} onSave={(fd) => act(() => upsertJobDescription(fd), "บันทึก JD แล้ว")} />
            </li>
          ) : (
            <li key={j.id} className="rounded-xl border border-border bg-background p-3">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold">{j.job_title}</p>
                  <p className="mt-0.5 whitespace-pre-wrap text-xs text-text-secondary">{j.description}</p>
                  {j.responsibilities && <p className="mt-1 whitespace-pre-wrap text-[11px] text-text-secondary"><strong>หน้าที่:</strong> {j.responsibilities}</p>}
                  {j.requirements && <p className="mt-1 whitespace-pre-wrap text-[11px] text-text-secondary"><strong>คุณสมบัติ:</strong> {j.requirements}</p>}
                </div>
                <button type="button" onClick={() => setEditing(j.id)} className="p-1.5 text-text-secondary hover:text-primary" aria-label="แก้ไข">
                  <Pencil size={13} />
                </button>
                <form
                  action={(fd) => {
                    if (window.confirm(`ลบ JD ของ ${j.job_title}?`)) act(() => deleteJobDescription(fd), "ลบแล้ว");
                  }}
                >
                  <input type="hidden" name="id" value={j.id} />
                  <button type="submit" className="p-1.5 text-text-secondary hover:text-red-600" aria-label="ลบ">
                    <Trash2 size={13} />
                  </button>
                </form>
              </div>
            </li>
          ),
        )}
        {jds.length === 0 && <li className="py-4 text-center text-sm text-text-secondary">ยังไม่มี JD</li>}
      </ul>

      {missing.length > 0 && (
        <div className="rounded-xl border border-border bg-background p-3">
          <p className="mb-1 text-[11px] font-bold text-text-secondary">ตำแหน่งที่ยังไม่มี JD ({missing.length})</p>
          <p className="text-xs text-text-secondary">{missing.map((t) => `${t.title} (${t.count})`).join(" · ")}</p>
        </div>
      )}
    </div>
  );
}

function JdEditor({ jd, titles, pending, onCancel, onSave }: { jd?: JDRow; titles: string[]; pending: boolean; onCancel: () => void; onSave: (fd: FormData) => void }) {
  return (
    <form action={onSave} className="space-y-2 rounded-xl border border-primary/30 bg-background p-3">
      {jd && <input type="hidden" name="id" value={jd.id} />}
      <input name="job_title" required defaultValue={jd?.job_title} list="jd-titles" placeholder="ชื่อตำแหน่ง (ตรงกับ job title ของพนักงาน)" className={INPUT} />
      <datalist id="jd-titles">
        {titles.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
      <textarea name="description" required defaultValue={jd?.description} rows={2} placeholder="ภาพรวมของงาน *" className={INPUT} />
      <textarea name="responsibilities" defaultValue={jd?.responsibilities} rows={2} placeholder="หน้าที่หลัก" className={INPUT} />
      <textarea name="requirements" defaultValue={jd?.requirements} rows={2} placeholder="คุณสมบัติ" className={INPUT} />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="px-2 py-1 text-xs text-text-secondary">ยกเลิก</button>
        <button type="submit" disabled={pending} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
          <CheckCircle2 size={12} /> บันทึก
        </button>
      </div>
    </form>
  );
}
