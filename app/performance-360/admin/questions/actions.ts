"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { getSql } from "@/lib/pg";
import { JOB_FAMILIES, JOB_LEVELS } from "@/lib/job-profile";
import { syncJobProfilesFromHr } from "@/lib/hire-date-sync";

const PAGE = "/performance-360/admin/questions";
const ANCHOR_KEYS = ["1", "3", "5", "L1", "L2", "L3", "L4"];

async function requireAdmin() {
  const s = await getSession();
  if (!s || s.role !== "admin") throw new Error("Admin only.");
}

const str = (fd: FormData, k: string) => ((fd.get(k) as string | null) ?? "").trim();

/** Edit one question (all forms that share its code): wording, behaviour anchors, on/off. */
export async function saveQuestionGroup(fd: FormData) {
  await requireAdmin();
  const code = str(fd, "code");
  const prompt = str(fd, "prompt");
  if (!code || !prompt) throw new Error("ต้องมีข้อความคำถาม");
  const anchors: Record<string, string> = {};
  for (const k of ANCHOR_KEYS) {
    const v = str(fd, `anchor_${k}`);
    if (v) anchors[k] = v;
  }
  const active = fd.get("active") === "on";
  const sql = getSql();
  await sql`
    UPDATE review_questions
    SET prompt_th = ${prompt}, anchors = ${sql.json(anchors)}, active = ${active}, updated_at = now()
    WHERE code = ${code}`;
  revalidatePath("/performance-360", "layout");
}

/** Edit the wording of one score on a scale ('level' or 'agree'). The 1/4/5-needs-a-reason rule stays fixed. */
export async function saveScaleLabel(fd: FormData) {
  await requireAdmin();
  const kind = str(fd, "kind");
  const value = Number(str(fd, "value"));
  const label = str(fd, "label");
  if (!["level", "agree"].includes(kind) || !(value >= 1 && value <= 5) || !label) throw new Error("ข้อมูลไม่ครบ");
  await getSql()`
    INSERT INTO review_scale_labels (kind, value, label_th, hint_th) VALUES (${kind}, ${value}, ${label}, ${str(fd, "hint")})
    ON CONFLICT (kind, value) DO UPDATE SET label_th = EXCLUDED.label_th, hint_th = EXCLUDED.hint_th`;
  revalidatePath("/performance-360", "layout");
}

/** Set someone's team / level by hand (kept on HR sync), or hand it back to HR with "auto". */
export async function setJobProfile(fd: FormData) {
  await requireAdmin();
  const id = Number(str(fd, "employee_id"));
  if (!Number.isInteger(id)) throw new Error("ไม่พบพนักงาน");
  const sql = getSql();
  if (fd.get("auto") === "1") {
    await sql`UPDATE employees SET job_profile_locked = false WHERE id = ${id}`;
    await syncJobProfilesFromHr();
  } else {
    const fam = str(fd, "family");
    const lvl = str(fd, "level");
    if (fam && !JOB_FAMILIES.some((f) => f.key === fam)) throw new Error("ทีมไม่ถูกต้อง");
    if (lvl && !JOB_LEVELS.some((l) => l.key === lvl)) throw new Error("ระดับไม่ถูกต้อง");
    await sql`UPDATE employees SET job_family = ${fam || null}, job_level = ${lvl || null}, job_profile_locked = true WHERE id = ${id}`;
  }
  revalidatePath(PAGE);
}
