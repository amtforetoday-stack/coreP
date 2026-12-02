export const REVIEW_QUESTIONS = [
  { id: "work_quality", th: "คุณภาพและประสิทธิภาพงาน", en: "Work Quality" },
  { id: "communication", th: "การสื่อสาร", en: "Communication" },
  { id: "teamwork", th: "การทำงานร่วมกัน", en: "Teamwork" },
  { id: "initiative", th: "ความคิดริเริ่มและการแก้ปัญหา", en: "Initiative" },
  { id: "accountability", th: "ความรับผิดชอบ", en: "Accountability" },
];

export const SCORE_LABELS: Record<number, { th: string; color: string }> = {
  1: { th: "ต้องพัฒนามาก", color: "#ef4444" },
  2: { th: "ต้องพัฒนา", color: "#f59e0b" },
  3: { th: "ปกติ", color: "#64748b" },
  4: { th: "ดี", color: "#3b82f6" },
  5: { th: "ดีเยี่ยม", color: "#10b981" },
};
