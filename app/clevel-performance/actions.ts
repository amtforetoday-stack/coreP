"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { getSql } from "@/lib/pg";

/** Gross margin % from the P&L (no automatic source) — admin only. */
export async function saveGrossMarginAction(form: FormData): Promise<void> {
  const s = await getSession();
  if (!s || s.role !== "admin") return;
  const year = Number(form.get("year"));
  const raw = String(form.get("gm") ?? "").trim();
  const gm = raw === "" ? null : Number(raw);
  if (!Number.isInteger(year) || (gm !== null && (!Number.isFinite(gm) || gm < -100 || gm > 100))) return;
  const asOf = String(form.get("asOf") ?? "").trim().slice(0, 60) || null;
  await getSql()`
    UPDATE clevel_settings SET gross_margin_actual = ${gm}, gross_margin_as_of = ${asOf},
      gross_margin_updated_by = ${s.email}, gross_margin_updated_at = now()
    WHERE year = ${year}`;
  revalidatePath("/clevel-performance");
}
