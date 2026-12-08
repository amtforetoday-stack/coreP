import { getSql } from "./pg";

/**
 * ClickUp → "who works with whom". Two people score +1 for every task they share
 * (as assignee or creator) that was updated inside the window. Stored in collaboration_pairs
 * (one row per pair, smaller id first) and used by the peer bot (lib/peer-bot.ts).
 * Token: CLICKUP_API_TOKEN (Vercel env, personal token "pk_…"). Read-only use of the API.
 */

const API = "https://api.clickup.com/api/v2";
const MAX_PAGES = 200;

export function clickupConfigured(): boolean {
  return !!process.env.CLICKUP_API_TOKEN;
}

type CuUser = { id: number; email?: string | null };
type CuTask = { assignees?: CuUser[]; creator?: CuUser | null };

async function cu<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    headers: { Authorization: process.env.CLICKUP_API_TOKEN ?? "" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`ClickUp ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

export type ClickupSyncResult = { tasks: number; pairs: number; people: number };

/** Rebuilds collaboration_pairs from ClickUp tasks updated between from and to (YYYY-MM-DD). */
export async function syncCollaborationFromClickup(from: string, to: string): Promise<ClickupSyncResult> {
  if (!clickupConfigured()) throw new Error("ยังไม่ได้ตั้งค่า CLICKUP_API_TOKEN ใน Vercel");
  const sql = getSql();
  const emps = await sql<{ id: number; email: string }[]>`SELECT id::int, lower(email) AS email FROM employees WHERE active = 1 AND email IS NOT NULL`;
  const empByEmail = new Map(emps.map((e) => [e.email, e.id]));

  const { teams } = await cu<{ teams: { id: string; members?: { user: CuUser }[] }[] }>("/team");
  const gt = new Date(from + "T00:00:00+07:00").getTime();
  const lt = new Date(to + "T23:59:59+07:00").getTime();

  const score = new Map<string, number>();
  const seen = new Set<number>();
  let tasks = 0;
  for (const team of teams) {
    // ClickUp user id → employee id (task payloads usually carry email too; members fill the gaps)
    const cuToEmp = new Map<number, number>();
    for (const m of team.members ?? []) {
      const id = m.user.email ? empByEmail.get(m.user.email.toLowerCase()) : undefined;
      if (id) cuToEmp.set(m.user.id, id);
    }
    const empOf = (u: CuUser | null | undefined) => {
      if (!u) return undefined;
      return cuToEmp.get(u.id) ?? (u.email ? empByEmail.get(u.email.toLowerCase()) : undefined);
    };
    for (let page = 0; page < MAX_PAGES; page++) {
      const q = new URLSearchParams({
        page: String(page),
        include_closed: "true",
        subtasks: "true",
        date_updated_gt: String(gt),
        date_updated_lt: String(lt),
      });
      const r = await cu<{ tasks: CuTask[]; last_page?: boolean }>(`/team/${team.id}/task?${q}`);
      for (const t of r.tasks) {
        tasks++;
        const ids = [...new Set([...(t.assignees ?? []).map(empOf), empOf(t.creator)].filter((x): x is number => !!x))];
        ids.forEach((x) => seen.add(x));
        for (let i = 0; i < ids.length; i++)
          for (let j = i + 1; j < ids.length; j++) {
            const [a, b] = ids[i] < ids[j] ? [ids[i], ids[j]] : [ids[j], ids[i]];
            const k = `${a}:${b}`;
            score.set(k, (score.get(k) ?? 0) + 1);
          }
      }
      if (r.last_page || r.tasks.length === 0) break;
    }
  }

  const a: number[] = [];
  const b: number[] = [];
  const s: number[] = [];
  for (const [k, v] of score) {
    const [x, y] = k.split(":").map(Number);
    a.push(x);
    b.push(y);
    s.push(v);
  }
  await sql.begin(async (tx) => {
    await tx`DELETE FROM collaboration_pairs`;
    if (a.length)
      await tx`
        INSERT INTO collaboration_pairs (person_id, collaborator_id, score)
        SELECT * FROM unnest(${a}::bigint[], ${b}::bigint[], ${s}::numeric[])`;
  });
  return { tasks, pairs: a.length, people: seen.size };
}

export type ClickupStatus =
  | { ok: true; workspaces: { name: string; members: number; matched: number }[]; corePActive: number }
  | { ok: false; error: string };

/** Connection check for the admin page: can the token list workspaces, and how many members match Core P by email. */
export async function clickupStatus(): Promise<ClickupStatus> {
  if (!clickupConfigured()) return { ok: false, error: "ยังไม่ได้ตั้งค่า CLICKUP_API_TOKEN ใน Vercel" };
  try {
    const { teams } = await cu<{ teams: { name: string; members?: { user: CuUser }[] }[] }>("/team");
    const emps = await getSql()<{ email: string }[]>`SELECT lower(email) AS email FROM employees WHERE active = 1 AND email IS NOT NULL`;
    const set = new Set(emps.map((e) => e.email));
    return {
      ok: true,
      corePActive: set.size,
      workspaces: teams.map((t) => ({
        name: t.name,
        members: t.members?.length ?? 0,
        matched: (t.members ?? []).filter((m) => m.user.email && set.has(m.user.email.toLowerCase())).length,
      })),
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, error: /OAUTH|401/.test(msg) ? `token ใช้ไม่ได้ (${msg.slice(0, 80)}) — สร้างใหม่ใน ClickUp แล้ววางใน Vercel อีกครั้ง` : msg };
  }
}
