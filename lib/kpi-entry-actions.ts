"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "./auth";
import { getSql } from "./pg";
import { TOPIC_MAP, type KpiTopic } from "./kpi";
import { ALLOWED_FILE, ENTRY_FROM, MAX_FILE_BYTES, ensureEntryTable, entryMonths, entryScope, manualTopics } from "./kpi-entry";

export type EntryResult = { ok: true; message: string } | { ok: false; error: string };

export async function saveKpiEntryAction(form: FormData): Promise<EntryResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: "กรุณาเข้าสู่ระบบ" };

  const employeeId = Number(form.get("employee_id"));
  const topic = String(form.get("topic") ?? "") as KpiTopic;
  const monthKey = String(form.get("month_key") ?? "");
  const rawValue = String(form.get("value") ?? "").trim().replace(/,/g, "").replace(/[%฿]/g, "");
  // accept a link pasted without "https://" (e.g. docs.google.com/...) or with text around it
  let link = String(form.get("evidence_link") ?? "").trim();
  const found = link.match(/https?:\/\/\S+/i);
  if (found) link = found[0];
  else if (link && /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(link)) link = `https://${link}`;
  const note = String(form.get("note") ?? "").trim().slice(0, 1000) || null;
  const file = form.get("evidence_file");

  const people = await entryScope(session);
  const emp = people.find((e) => e.id === employeeId);
  if (!emp) return { ok: false, error: "คุณบันทึกให้คนนี้ไม่ได้" };
  if (!TOPIC_MAP[topic] || !manualTopics(emp).includes(topic)) {
    return { ok: false, error: "หัวข้อนี้ดึงจากระบบอัตโนมัติ หรือไม่ใช่ KPI ของคนนี้ — กรอกเองไม่ได้" };
  }
  if (monthKey < ENTRY_FROM || !entryMonths().includes(monthKey)) {
    return { ok: false, error: "เดือนนี้บันทึกไม่ได้ (ม.ค.–มี.ค. 2026 ใช้ตัวเลขเดิม · เดือนอนาคตยังไม่เปิด)" };
  }
  if (rawValue === "" || !Number.isFinite(Number(rawValue))) return { ok: false, error: "กรอกตัวเลขให้ถูกต้อง" };
  const value = Number(rawValue);
  if (value < 0) return { ok: false, error: "ตัวเลขต้องไม่ติดลบ" };

  let evidenceLink: string | null = null;
  if (link) {
    try {
      const u = new URL(link);
      if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error();
      evidenceLink = u.toString().slice(0, 2000);
    } catch {
      return { ok: false, error: "ลิงก์หลักฐานไม่ถูกต้อง — วางลิงก์เต็ม เช่น https://docs.google.com/..." };
    }
  }

  let fileName: string | null = null, fileType: string | null = null, fileData: Buffer | null = null;
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_FILE_BYTES) return { ok: false, error: "ไฟล์ใหญ่เกิน 4 MB — ย่อรูป หรือแนบเป็นลิงก์แทน" };
    if (!ALLOWED_FILE.test(file.type)) return { ok: false, error: "รับเฉพาะรูปภาพ, PDF, Excel, Word, PowerPoint หรือ CSV" };
    fileName = file.name.slice(0, 200);
    fileType = file.type;
    fileData = Buffer.from(await file.arrayBuffer());
  }
  if (!evidenceLink && !fileData) return { ok: false, error: "ต้องแนบหลักฐาน: รูป ไฟล์ หรือลิงก์ อย่างน้อย 1 อย่าง" };

  await ensureEntryTable();
  const sql = getSql();
  const old = await sql.begin(async (tx) => {
    const prev = await tx<{ value: number | null }[]>`
      SELECT value FROM kpi_actuals WHERE employee_id = ${employeeId} AND topic = ${topic} AND month_key = ${monthKey} FOR UPDATE`;
    await tx`
      INSERT INTO kpi_entries (employee_id, topic, month_key, old_value, new_value, note, evidence_link,
                               file_name, file_type, file_size, file_data, entered_by)
      VALUES (${employeeId}, ${topic}, ${monthKey}, ${prev[0]?.value ?? null}, ${value}, ${note}, ${evidenceLink},
              ${fileName}, ${fileType}, ${fileData?.length ?? null}, ${fileData}, ${session.email})`;
    await tx`
      INSERT INTO kpi_actuals (employee_id, topic, month_key, value, updated_at)
      VALUES (${employeeId}, ${topic}, ${monthKey}, ${value}, to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'))
      ON CONFLICT (employee_id, topic, month_key)
      DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`;
    return prev[0]?.value ?? null;
  });

  revalidatePath("/kpi-entry");
  revalidatePath("/core-performance");
  revalidatePath("/my-performance");
  revalidatePath("/input");
  const label = TOPIC_MAP[topic].shortLabel ?? TOPIC_MAP[topic].label;
  return { ok: true, message: `บันทึก ${label} ${monthKey} ของ ${emp.name} = ${value}${old !== null ? ` (เดิม ${old})` : ""}` };
}
