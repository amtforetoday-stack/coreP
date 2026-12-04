/** The KPI template (owner 2026-12-04): every KPI answers the same 4 questions. */
export const KPI_QUESTIONS = [
  { key: "what", label: "วัดจากอะไร", hint: "เช่น ยอดขาย SEO (บาท) · ยิ่งมากยิ่งดี" },
  { key: "how", label: "วัดอย่างไร", hint: "เช่น ยอด Invoice ก่อน VAT − ใบลดหนี้" },
  { key: "when", label: "วัดเมื่อไหร่", hint: "เช่น รายเดือน · ไตรมาส = รวม 3 เดือน" },
  { key: "source", label: "ข้อมูลมาจากไหน", hint: "เช่น PEAK อัตโนมัติ / กรอกเอง + หลักฐาน" },
] as const;
