import { NextResponse } from "next/server";
import { isRealAdmin } from "@/lib/review-360";
import { csvResponse } from "@/lib/csv-response";

const NOTES = `# Core P — collaboration data (for peer-review auto-match)
# One row per pair. '#' lines are ignored. Required columns:
#   person_email, collaborator_email, score
# score = how much the two work together (higher = more): meetings, messages,
#   shared projects... the engine only uses it to rank each person's top collaborators.
# Direction doesn't matter: one A,B row counts for both A->B and B->A.
# Re-uploading overwrites the score for the same pair.
# Emails not found in the employee list are skipped (not an error).`;

export async function GET() {
  if (!(await isRealAdmin())) return new NextResponse("Forbidden", { status: 403 });
  return csvResponse(
    "corep-collaboration-template.csv",
    [
      ["person_email", "collaborator_email", "score"],
      ["boy@foretoday.asia", "pim@foretoday.asia", "42"],
      ["boy@foretoday.asia", "tom@foretoday.asia", "31"],
      ["pim@foretoday.asia", "joy@foretoday.asia", "27"],
    ],
    NOTES.split("\n"),
  );
}
