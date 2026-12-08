"use server";

import { revalidatePath } from "next/cache";
import { getSql } from "@/lib/pg";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import { computeSummaries, ensureReviewTestSchema, generateAssignments, getCycleWithTest } from "@/lib/review-test";

async function requireAdmin() {
  const session = await getSession();
  if (!session || session.role !== "admin") redirect("/");
}

export async function createCycleAction(formData: FormData) {
  await requireAdmin();
  const sql = getSql();
  const name = formData.get("name") as string;
  const start = formData.get("start_date") as string;
  const end = formData.get("end_date") as string;
  const cutoff = (formData.get("probation_cutoff_date") as string) || null;
  const notes = (formData.get("notes") as string) || null;
  const isTest = formData.get("is_test") === "on";
  await ensureReviewTestSchema();

  await sql`
    INSERT INTO review_cycles (name, start_date, end_date, probation_cutoff_date, notes, status, is_test)
    VALUES (${name}, ${start}::date, ${end}::date, ${cutoff}::date, ${notes}, 'draft', ${isTest})
  `;
  revalidatePath("/admin/cycles");
  revalidatePath("/performance-360");
}

export async function activateCycleAction(formData: FormData) {
  await requireAdmin();
  const sql = getSql();
  const id = formData.get("id") as string;
  // only one active real cycle (and one active test cycle) at a time
  const me = await getCycleWithTest(id);
  if (!me) return;
  await sql`UPDATE review_cycles SET status = 'draft' WHERE status = 'active' AND id != ${id} AND is_test = ${me.is_test}`;
  await sql`
    UPDATE review_cycles
    SET status = 'active', phase = 'peer_pick', activated_at = now()
    WHERE id = ${id}
  `;
  revalidatePath("/admin/cycles");
  revalidatePath("/performance-360");
}

export async function advancePhaseAction(formData: FormData) {
  await requireAdmin();
  const sql = getSql();
  const id = formData.get("id") as string;
  const current = formData.get("phase") as string;
  const next =
    current === "peer_pick" ? "peer_curate" :
    current === "peer_curate" ? "in_review" :
    null;

  if (!next) return;
  await sql`UPDATE review_cycles SET phase = ${next} WHERE id = ${id}`;
  // in review: create every review (self, boss, upward, peers) so people have forms to fill
  if (next === "in_review") {
    const cycle = await getCycleWithTest(id);
    if (cycle) await generateAssignments(cycle);
  }
  revalidatePath("/admin/cycles");
  revalidatePath("/performance-360");
}

export async function closeCycleAction(formData: FormData) {
  await requireAdmin();
  const sql = getSql();
  const id = formData.get("id") as string;
  // score everyone from the submitted reviews before closing
  await computeSummaries(id);
  await sql`
    UPDATE review_cycles SET status = 'closed', phase = null, closed_at = now()
    WHERE id = ${id}
  `;
  revalidatePath("/admin/cycles");
  revalidatePath("/performance-360");
}

export async function deleteCycleAction(formData: FormData) {
  await requireAdmin();
  const sql = getSql();
  const id = formData.get("id") as string;
  // real cycles only while draft; a test cycle can be removed any time (all its data goes with it)
  await ensureReviewTestSchema();
  await sql`DELETE FROM review_cycles WHERE id = ${id} AND (status = 'draft' OR is_test)`;
  revalidatePath("/admin/cycles");
  revalidatePath("/performance-360");
}

/** Test cycle: who takes part. */
export async function setParticipantsAction(formData: FormData) {
  await requireAdmin();
  await ensureReviewTestSchema();
  const sql = getSql();
  const id = formData.get("id") as string;
  const cycle = await getCycleWithTest(id);
  if (!cycle?.is_test) return;
  const ids = formData.getAll("employee_id").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  await sql.begin(async (tx) => {
    await tx`DELETE FROM review_cycle_participants WHERE cycle_id = ${id}`;
    for (const e of ids) await tx`INSERT INTO review_cycle_participants (cycle_id, employee_id) VALUES (${id}, ${e}) ON CONFLICT DO NOTHING`;
  });
  revalidatePath("/admin/cycles");
  revalidatePath("/performance-360");
}

/** Re-score a closed cycle (e.g. after more reviews came in). */
export async function recomputeAction(formData: FormData) {
  await requireAdmin();
  await computeSummaries(formData.get("id") as string);
  revalidatePath("/admin/cycles");
  revalidatePath("/performance-360");
}
