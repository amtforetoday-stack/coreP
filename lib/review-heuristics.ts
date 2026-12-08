/**
 * Rule-based answer checker — a zero-cost stand-in for the AI comment audit.
 *
 * Flags likely rating/justification mismatches without any API call, so
 * leadership gets a "look here" signal during calibration for free. It is
 * intentionally conservative: it only flags clear cases to avoid noise, and
 * every flag is advisory — it never changes a score.
 */

export type AnswerFlag = {
  severity: "warn" | "note";
  reason: string;
};

// Strongly-positive / strongly-negative Thai cues (kept short + high-signal).
const POSITIVE = [
  "ดีมาก",
  "ยอดเยี่ยม",
  "เยี่ยม",
  "ดีเยี่ยม",
  "ประทับใจ",
  "สุดยอด",
  "เก่งมาก",
];
const NEGATIVE = [
  "แย่",
  "ผิดบ่อย",
  "ผิดพลาด",
  "บกพร่อง",
  "ล่าช้า",
  "ไม่ผ่าน",
  "ต้องปรับปรุง",
  "มีปัญหา",
  "ไม่ดี",
];

// Signals that a comment describes a concrete outcome (numbers, %, impact
// words). Used to catch inflated 4/5 ratings backed only by vague praise.
const CONCRETE =
  /[0-9๐-๙]|%|เปอร์เซ็น|ผลลัพธ์|ยอด|รายได้|กำไร|ประหยัด|เพิ่มขึ้น|ลดลง|เท่าตัว|ลูกค้า|โปรเจก|ริเริ่ม|นำทีม|แก้ปัญหา|พัฒนา(?:ระบบ|กระบวนการ)/;

export function flagAnswer(
  rating: number | null,
  comment: string | null,
): AnswerFlag | null {
  if (rating == null) return null;
  const c = (comment ?? "").trim();
  if (c === "") return null; // blank 1/4/5 is already downgraded by the DB trigger

  const hasPos = POSITIVE.some((w) => c.includes(w));
  const hasNeg = NEGATIVE.some((w) => c.includes(w));

  // 1) Sentiment vs score mismatch — the strongest signal.
  if (rating >= 4 && hasNeg && !hasPos) {
    return { severity: "warn", reason: "คำอธิบายออกไปทางลบ แต่ให้คะแนนสูง" };
  }
  if (rating <= 2 && hasPos && !hasNeg) {
    return { severity: "warn", reason: "คำอธิบายออกไปทางบวก แต่ให้คะแนนต่ำ" };
  }

  // 2) High score (4–5 = beyond-JD impact) not backed by anything concrete.
  if (rating >= 4) {
    if (c.length < 25) {
      return { severity: "warn", reason: "คำอธิบายสั้นไปสำหรับคะแนน 4–5" };
    }
    if (!CONCRETE.test(c)) {
      return {
        severity: "note",
        reason: "ไม่มีผลลัพธ์/ตัวเลขที่จับต้องได้ — อาจให้คะแนนเกินจริง",
      };
    }
  }

  // 3) Low score (1–2) with too little detail to justify it.
  if (rating <= 2 && c.length < 20) {
    return { severity: "note", reason: "คำอธิบายสั้นสำหรับคะแนน 1–2" };
  }

  return null;
}
