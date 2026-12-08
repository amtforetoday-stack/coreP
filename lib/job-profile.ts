/**
 * Job family (ทีม/สายงาน) and level (ระดับตำแหน่ง) used by Performance 360 to pick
 * the role questions (section B) and the "what a 3 looks like" bar for the level.
 * Client + server safe (no DB imports).
 */

export type JobFamily =
  | "am"
  | "strategy"
  | "performance"
  | "seo"
  | "creative"
  | "cg"
  | "influencer"
  | "amt"
  | "support"
  | "management";

export type JobLevel = "L1" | "L2" | "L3" | "L4";

export const JOB_FAMILIES: { key: JobFamily; label: string }[] = [
  { key: "am", label: "Account Manager" },
  { key: "strategy", label: "Strategy" },
  { key: "performance", label: "Performance (PPM)" },
  { key: "seo", label: "SEO / AEO" },
  { key: "creative", label: "Creative / Content" },
  { key: "cg", label: "Graphic & Video" },
  { key: "influencer", label: "Influencer" },
  { key: "amt", label: "AMT (Analytics & Martech)" },
  { key: "support", label: "Support (บัญชี / HR / Marketing Exec)" },
  { key: "management", label: "C-level" },
];

export const JOB_LEVELS: { key: JobLevel; label: string; hint: string }[] = [
  { key: "L1", label: "L1 Junior", hint: "ทำงานที่ได้รับมอบหมายได้ถูกต้อง ถามเมื่อไม่แน่ใจ" },
  { key: "L2", label: "L2 Specialist", hint: "ทำงานของตัวเองได้ครบวงจรโดยไม่ต้องมีคนคุม" },
  { key: "L3", label: "L3 Senior", hint: "ยกระดับงาน แก้ปัญหายาก สอนคนอื่น" },
  { key: "L4", label: "L4 Supervisor / Manager", hint: "ทำให้ทั้งทีมได้ผลลัพธ์ วางมาตรฐาน และพัฒนาคน" },
];

export const familyLabel = (f: string | null | undefined) => JOB_FAMILIES.find((x) => x.key === f)?.label ?? "ยังไม่ระบุทีม";
export const levelLabel = (l: string | null | undefined) => JOB_LEVELS.find((x) => x.key === l)?.label ?? "ยังไม่ระบุระดับ";

const DEPT_FAMILY: Record<string, JobFamily> = {
  "account manager": "am",
  accounting: "support",
  "accounting and financial": "support",
  people: "support",
  "marketing executive": "support",
  "analytics and martech": "amt",
  "creative marketer": "creative",
  "graphic designer": "cg",
  "influencer marketing": "influencer",
  management: "management",
  "performance marketer": "performance",
  "seo specialist": "seo",
  "strategy consultant": "strategy",
};

/** Map an HR record (department, job title, org level) to family + level. Unknown parts come back null. */
export function deriveJobProfile(e: { department: string | null; job_title: string | null; org_level?: string | null }): {
  family: JobFamily | null;
  level: JobLevel | null;
} {
  const dept = (e.department ?? "").trim().toLowerCase();
  const title = (e.job_title ?? "").trim();
  const org = (e.org_level ?? "").toLowerCase();
  let family: JobFamily | null = DEPT_FAMILY[dept] ?? null;
  if (/marketing executive/i.test(title)) family = "support";

  let level: JobLevel | null = null;
  if (org === "management" || family === "management") level = "L4";
  else if (org === "intern" || /\b(intern|trainee|junior)\b/i.test(title)) level = "L1";
  else if (/supervisor|people manager/i.test(title)) level = "L4";
  else if (/^senior\b/i.test(title)) level = "L3";
  else if (/specialist|account manager|accountant|strategy consultant/i.test(title)) level = "L2";
  else if (title || org) level = "L1";
  return { family, level };
}
