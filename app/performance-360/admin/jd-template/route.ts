import { NextResponse } from "next/server";
import { isRealAdmin } from "@/lib/review-360";
import { csvResponse } from "@/lib/csv-response";

const NOTES = `# Core P — Job Descriptions bulk import template
# One row per job title (must match employees' job title). '#' lines are ignored.
# Required columns: job_title, description (overview/summary)
# Optional columns: responsibilities, requirements (leave blank to skip)
# A cell with commas or line breaks must be wrapped in double quotes ("), interior " doubled ("").
# Uploading again overwrites the JD for the same job title.`;

export async function GET() {
  if (!(await isRealAdmin())) return new NextResponse("Forbidden", { status: 403 });
  return csvResponse(
    "corep-jd-template.csv",
    [
      ["job_title", "description", "responsibilities", "requirements"],
      [
        "Account Manager",
        "Own 3-5 client accounts and keep them on track.",
        "Deliver weekly status + monthly reports on schedule. Run client reviews. Flag risks early.",
        "1-2 yrs account/client experience. Strong communication. Comfortable with reporting tools.",
      ],
      [
        "Graphic Designer",
        "Produce on-brand visual assets.",
        "Deliver assets per creative brief. Keep brand consistency. Hit turnaround SLAs.",
        "Portfolio of brand/marketing work. Proficient in the design toolchain. Strong attention to detail.",
      ],
    ],
    NOTES.split("\n"),
  );
}
