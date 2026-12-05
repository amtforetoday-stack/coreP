"use server";

import { revalidatePath } from "next/cache";
import { getSql } from "@/lib/pg";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";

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

  await sql`
    INSERT INTO review_cycles (name, start_date, end_date, probation_cutoff_date, notes, status)
    VALUES (${name}, ${start}::date, ${end}::date, ${cutoff}::date, ${notes}, 'draft')
  `;
  revalidatePath("/admin/cycles");
  revalidatePath("/performance-360");
}

export async function activateCycleAction(formData: FormData) {
  await requireAdmin();
  const sql = getSql();
  const id = formData.get("id") as string;
  // only one active cycle at a time
  await sql`UPDATE review_cycles SET status = 'draft' WHERE status = 'active' AND id != ${id}`;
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
  revalidatePath("/admin/cycles");
  revalidatePath("/performance-360");
}

export async function closeCycleAction(formData: FormData) {
  await requireAdmin();
  const sql = getSql();
  const id = formData.get("id") as string;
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
  await sql`DELETE FROM review_cycles WHERE id = ${id} AND status = 'draft'`;
  revalidatePath("/admin/cycles");
}
