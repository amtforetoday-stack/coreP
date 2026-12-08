import { redirect } from "next/navigation";
import { getSql } from "@/lib/pg";
import { aiReviewConfigured } from "@/lib/ai-review";
import { isRealAdmin } from "@/lib/review-360";
import { ReviewShell } from "@/components/reviews/shell";
import { JdPanel, type JDRow } from "@/components/reviews/jd-panel";

export const metadata = { title: "Job Descriptions · Performance 360" };
export const dynamic = "force-dynamic";

export default async function JobDescriptionsPage() {
  if (!(await isRealAdmin())) redirect("/");
  const sql = getSql();
  const [jds, titles] = await Promise.all([
    sql<JDRow[]>`
      SELECT id::text, job_title, description, coalesce(responsibilities, '') AS responsibilities,
             coalesce(requirements, '') AS requirements, updated_at::text
      FROM job_descriptions WHERE active ORDER BY lower(job_title)`,
    sql<{ title: string; count: number }[]>`
      SELECT btrim(job_title) AS title, count(*)::int AS count FROM employees
      WHERE active = 1 AND btrim(coalesce(job_title, '')) <> ''
      GROUP BY 1 ORDER BY 2 DESC, 1`,
  ]);
  return (
    <ReviewShell title="Job Descriptions" subtitle="JD ต่อตำแหน่งงาน — AI ใช้เทียบกับคอมเมนต์ของผู้ประเมิน" back={{ href: "/performance-360/admin", label: "กลับไปจัดการรอบประเมิน" }} wide>
      <JdPanel jds={jds} titles={titles} aiEnabled={aiReviewConfigured()} />
    </ReviewShell>
  );
}
