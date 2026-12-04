import { getSql } from "./pg";
import { getCorePerformance } from "./performance";
import { quarterCloseAt } from "./quarter-score";
import { ensureQuarterTables } from "./quarter-store";

/**
 * Freeze one quarter for every active person: their live quarter cells (actual, goal, %, months)
 * are stored and Core Performance shows those from then on. Re-running replaces the snapshot.
 */
export async function closeQuarter(year: number, quarter: number, by: string, note?: string): Promise<{ people: number; cells: number }> {
  await ensureQuarterTables();
  const sql = getSql();
  const emps = await sql<{ id: number }[]>`SELECT id::int FROM employees WHERE active = 1`;
  const snaps: { employee_id: number; topic: string; data: unknown }[] = [];
  let people = 0;
  for (const e of emps) {
    const core = await getCorePerformance(e.id, year, { live: true });
    let any = false;
    for (const row of core.rows) {
      const cell = row.quarters.find((x) => x.q === quarter);
      if (!cell) continue;
      snaps.push({ employee_id: e.id, topic: row.topic.id, data: { ...cell, closed: true } });
      any = true;
    }
    if (any) people++;
  }
  await sql.begin(async (tx) => {
    await tx`DELETE FROM kpi_quarter_results WHERE year = ${year} AND quarter = ${quarter}`;
    for (const s of snaps) {
      await tx`INSERT INTO kpi_quarter_results (year, quarter, employee_id, topic, data) VALUES (${year}, ${quarter}, ${s.employee_id}, ${s.topic}, ${tx.json(s.data as never)})`;
    }
    await tx`
      INSERT INTO kpi_quarter_close (year, quarter, closed_at, closed_by, people) VALUES (${year}, ${quarter}, now(), ${by}, ${people})
      ON CONFLICT (year, quarter) DO UPDATE SET closed_at = now(), closed_by = EXCLUDED.closed_by, people = EXCLUDED.people`;
    await tx`INSERT INTO kpi_quarter_close_log (year, quarter, action, by_email, note) VALUES (${year}, ${quarter}, ${by === "auto" ? "auto-close" : "recalculate"}, ${by}, ${note ?? null})`;
  });
  return { people, cells: snaps.length };
}

/** Daily cron: close every quarter (this year and last) whose close date has passed and isn't closed yet. */
export async function autoCloseDue(now = new Date()): Promise<{ closed: string[] }> {
  await ensureQuarterTables();
  const sql = getSql();
  const done = new Set((await sql<{ k: string }[]>`SELECT year || '-' || quarter AS k FROM kpi_quarter_close`).map((r) => r.k));
  const y = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric" }).format(now));
  const closed: string[] = [];
  for (const year of [y - 1, y]) for (const q of [1, 2, 3, 4]) {
    if (year < 2026) continue; // Core P starts 2026
    if (done.has(`${year}-${q}`) || now < quarterCloseAt(year, q)) continue;
    await closeQuarter(year, q, "auto");
    closed.push(`Q${q}/${year}`);
  }
  return { closed };
}
