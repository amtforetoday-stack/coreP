/**
 * The reason behind a rating is written in 4 boxes (what / when / result / other) and stored as one
 * comment string, one "label: text" block per filled box — so the DB rule "1/4/5 need a comment" and the
 * AI check keep working on plain text.
 */
export const REASON_PARTS = [
  { key: "what", label: "ทำอะไร", hint: "เช่น ทำ template รายงานใหม่ให้ทีม" },
  { key: "when", label: "เมื่อไหร่", hint: "เช่น ส.ค. 2026 / โปรเจกต์ลูกค้า X" },
  { key: "result", label: "ผลลัพธ์เป็นอย่างไร", hint: "เช่น ลดเวลาทำรายงานลงครึ่งหนึ่ง" },
  { key: "other", label: "อื่น ๆ", hint: "ข้อมูลเพิ่มเติม (ถ้ามี)" },
] as const;

export type ReasonKey = (typeof REASON_PARTS)[number]["key"];
export type ReasonParts = Record<ReasonKey, string>;

const EMPTY: ReasonParts = { what: "", when: "", result: "", other: "" };

export function joinReason(p: ReasonParts): string {
  return REASON_PARTS.filter((x) => p[x.key] !== "")
    .map((x) => `${x.label}: ${p[x.key]}`)
    .join("\n");
}

/** Inverse of joinReason. Old free-text comments (no labels) land in "อื่น ๆ". */
export function splitReason(s: string | null | undefined): ReasonParts {
  const out: ReasonParts = { ...EMPTY };
  if (!s) return out;
  let cur: ReasonKey | null = null;
  const lines = s.split("\n");
  const head = (line: string) => REASON_PARTS.find((x) => line.startsWith(`${x.label}: `) || line === `${x.label}:`);
  if (!lines.some((l) => head(l))) return { ...out, other: s };
  for (const line of lines) {
    const h = head(line);
    if (h) {
      cur = h.key;
      out[cur] = line.slice(h.label.length + 1).replace(/^ /, "");
    } else if (cur) out[cur] += `\n${line}`;
    else out.other += (out.other ? "\n" : "") + line;
  }
  return out;
}
