import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getSql } from "@/lib/pg";
import { ensureEntryTable, entryScope } from "@/lib/kpi-entry";

export const dynamic = "force-dynamic";

/** Evidence file of one KPI entry — only for viewers who may see that person's KPI. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return new NextResponse("Unauthorized", { status: 401 });
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return new NextResponse("Not found", { status: 404 });

  await ensureEntryTable();
  const sql = getSql();
  const rows = await sql<{ employee_id: number; file_name: string | null; file_type: string | null; file_data: Buffer | null; entered_by: string }[]>`
    SELECT employee_id::int, file_name, file_type, file_data, entered_by FROM kpi_entries WHERE id = ${id}`;
  const r = rows[0];
  if (!r?.file_data) return new NextResponse("Not found", { status: 404 });

  const allowed = r.entered_by === session.email || (await entryScope(session)).some((e) => e.id === r.employee_id);
  if (!allowed) return new NextResponse("Forbidden", { status: 403 });

  const inline = /^image\/|^application\/pdf$/.test(r.file_type ?? "");
  const name = encodeURIComponent(r.file_name ?? `evidence-${id}`);
  return new NextResponse(new Uint8Array(r.file_data), {
    headers: {
      "Content-Type": r.file_type ?? "application/octet-stream",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${name}`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
