import { getSql } from "./pg";
import { getCorePerformance } from "./performance";

export type QuarterPerson = {
  id: number; name: string; team_id: string;
  score: number | null;
  kpis: { topic: string; label: string; pct: number | null; empty: number }[];
  empty: number;
};

/** Everyone's result for one quarter (frozen once closed): KPI %, quarter score, months still empty. */
export async function quarterOverview(year: number, quarter: number, only: { teamId?: string | null; employeeId?: number | null } = {}): Promise<QuarterPerson[]> {
  const { teamId, employeeId } = only;
  if (employeeId === null) return [];
  const emps = await getSql()<{ id: number; name: string; team_id: string }[]>`
    SELECT id::int, name, team_id FROM employees WHERE active = 1 ${employeeId ? getSql()`AND id = ${employeeId}` : teamId ? getSql()`AND team_id = ${teamId}` : getSql()``} ORDER BY team_id, name`;
  const out: QuarterPerson[] = [];
  for (const e of emps) {
    const core = await getCorePerformance(e.id, year);
    const kpis = core.rows.flatMap((r) => {
      const c = r.quarters.find((x) => x.q === quarter);
      return c ? [{ topic: r.topic.id, label: r.topic.shortLabel ?? r.topic.label, pct: c.pct, empty: c.months.filter((m) => m.missing).length }] : [];
    });
    if (!kpis.length) continue;
    out.push({ id: e.id, name: e.name, team_id: e.team_id, score: core.quarters.find((x) => x.q === quarter)?.score ?? null, kpis, empty: kpis.reduce((s, k) => s + k.empty, 0) });
  }
  return out;
}
