"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { Link2, Paperclip, Save } from "lucide-react";
import { saveKpiEntryAction } from "@/lib/kpi-entry-actions";
import { formatValue } from "@/lib/kpi";

export type EntryPerson = {
  id: number;
  name: string;
  team: string;
  topics: { id: string; label: string; kind: "percent" | "currency" | "number"; formula: string; period: "month" | "quarter" }[];
};

const MAX = 4 * 1024 * 1024;
const TH_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const monthName = (mk: string) => `${TH_MONTHS[Number(mk.slice(5)) - 1]} ${mk.slice(0, 4)}`;

/** Phone photos are often > 4 MB: shrink big images to ≤ 2000 px JPEG before upload. */
async function shrinkImage(f: File): Promise<File> {
  if (!f.type.startsWith("image/") || f.size <= 1.5 * 1024 * 1024 || f.type === "image/gif") return f;
  try {
    const bmp = await createImageBitmap(f);
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.85));
    return blob ? new File([blob], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : f;
  } catch {
    return f;
  }
}

export function KpiEntryForm({ people, months, current, defaultEmployeeId }: {
  people: EntryPerson[];
  months: string[];
  current: Record<string, number>;
  defaultEmployeeId: number | null;
}) {
  const [empId, setEmpId] = useState<number>(defaultEmployeeId ?? people[0]?.id ?? 0);
  const person = people.find((p) => p.id === empId) ?? people[0];
  const [topicId, setTopicId] = useState<string>(person?.topics[0]?.id ?? "");
  const topic = person?.topics.find((t) => t.id === topicId) ?? person?.topics[0];
  const [month, setMonth] = useState(months[1] ?? months[0]);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  const now = useMemo(() => (person && topic ? current[`${person.id}:${topic.id}:${month}`] : undefined), [person, topic, month, current]);

  if (!people.length) return <p className="text-sm text-muted">ไม่มีคนที่คุณบันทึกให้ได้</p>;

  async function submit(fd: FormData) {
    setResult(null);
    const f = fd.get("evidence_file");
    if (f instanceof File && f.size > 0) {
      const small = await shrinkImage(f);
      if (small.size > MAX) return setResult({ ok: false, text: "ไฟล์ใหญ่เกิน 4 MB — ย่อไฟล์ หรือแนบเป็นลิงก์แทน" });
      fd.set("evidence_file", small);
    } else {
      fd.delete("evidence_file");
    }
    if (!(fd.get("evidence_file")) && !String(fd.get("evidence_link") ?? "").trim()) {
      return setResult({ ok: false, text: "ต้องแนบหลักฐาน: รูป ไฟล์ หรือลิงก์ อย่างน้อย 1 อย่าง" });
    }
    start(async () => {
      const r = await saveKpiEntryAction(fd);
      if (r.ok) {
        setResult({ ok: true, text: r.message });
        formRef.current?.reset();
      } else setResult({ ok: false, text: r.error });
    });
  }

  const field = "ft-focus h-10 w-full rounded-lg border border-border bg-white px-3 text-sm";
  return (
    <form ref={formRef} action={submit} className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <label className="space-y-1 text-sm">
          <span className="text-xs text-muted">พนักงาน</span>
          <select name="employee_id" value={person?.id} onChange={(e) => { const p = people.find((x) => x.id === Number(e.target.value)); setEmpId(Number(e.target.value)); setTopicId(p?.topics[0]?.id ?? ""); }} className={field}>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.team}{p.topics.length ? "" : " (ไม่มีหัวข้อกรอกเอง)"}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-xs text-muted">หัวข้อ (เฉพาะที่กรอกเอง)</span>
          <select name="topic" value={topic?.id ?? ""} onChange={(e) => setTopicId(e.target.value)} className={field} disabled={!person?.topics.length}>
            {person?.topics.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-xs text-muted">เดือน</span>
          <select name="month_key" value={month} onChange={(e) => setMonth(e.target.value)} className={field}>
            {months.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}
          </select>
        </label>
      </div>

      {!person?.topics.length ? (
        <p className="rounded-lg bg-surface-muted px-4 py-3 text-sm text-muted">KPI ของคนนี้ดึงจากระบบอัตโนมัติทั้งหมด ไม่ต้องกรอก</p>
      ) : (
        <>
          {topic && (
            <div className="rounded-lg bg-surface-muted px-4 py-3 text-xs text-muted">
              <b className="text-foreground">สูตร:</b> {topic.formula}
              {topic.period === "quarter" && " · กรอกยอดของแต่ละเดือน ระบบรวม/เฉลี่ยเป็นไตรมาสให้"}
              <span className="ml-2">· ค่าปัจจุบัน {monthName(month)}: <b className="text-foreground">{now !== undefined ? formatValue(now, topic.kind) : "ยังไม่มี"}</b></span>
            </div>
          )}
          <div className="grid gap-4 md:grid-cols-3">
            <label className="space-y-1 text-sm">
              <span className="text-xs text-muted">ตัวเลขจริง {topic?.kind === "percent" ? "(%)" : topic?.kind === "currency" ? "(บาท)" : ""}</span>
              <input name="value" required inputMode="decimal" placeholder="เช่น 95" className={field} />
            </label>
            <label className="space-y-1 text-sm">
              <span className="flex items-center gap-1 text-xs text-muted"><Paperclip className="h-3 w-3" /> แนบรูป / ไฟล์ (≤ 4 MB)</span>
              <input name="evidence_file" type="file" accept="image/*,.pdf,.xlsx,.xls,.csv,.docx,.pptx" className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-surface-muted file:px-3 file:py-2 file:text-sm" />
            </label>
            <label className="space-y-1 text-sm">
              <span className="flex items-center gap-1 text-xs text-muted"><Link2 className="h-3 w-3" /> หรือ ลิงก์หลักฐาน</span>
              <input name="evidence_link" type="text" inputMode="url" autoComplete="off" placeholder="https://docs.google.com/..." className={field} />
            </label>
          </div>
          <label className="block space-y-1 text-sm">
            <span className="text-xs text-muted">หมายเหตุ (ถ้ามี)</span>
            <input name="note" maxLength={1000} placeholder="ที่มาของตัวเลข / เหตุผลที่แก้" className={field} />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={pending} className="ft-focus inline-flex items-center gap-1.5 rounded-full ft-gradient px-5 py-2 text-sm font-medium text-white disabled:opacity-60">
              <Save className="h-4 w-4" /> {pending ? "กำลังบันทึก…" : "บันทึก"}
            </button>
            {result && <span className={`text-sm ${result.ok ? "text-emerald-700" : "text-red-600"}`}>{result.text}</span>}
          </div>
        </>
      )}
    </form>
  );
}
