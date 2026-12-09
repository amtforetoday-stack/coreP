import { getSql } from "@/lib/pg";
import { sendMails } from "@/lib/mailer";
import PARTS from "./parts.json";

/**
 * "Core Performance - New Gen" announcement series: one part per weekday at 10:00 Bangkok
 * (10–18 Dec 2026). HTML is built by Desktop/Code /new-gen-emails/build.py.
 * Recipients: active staff with an @foretoday.asia address, no interns (same rule as Performance 360).
 */
export const CAMPAIGN = "new-gen-2026-2";
const SEND_HOUR_BKK = 10;
const FROM = "ForeToday People Team";

type Part = { part: number; send_on: string; subject: string; html: string };
const parts = PARTS as Part[];

/** Bangkok date (YYYY-MM-DD) and hour. */
function bangkokNow(now = new Date()) {
  const t = new Date(now.getTime() + 7 * 3600_000);
  return { date: t.toISOString().slice(0, 10), hour: t.getUTCHours() };
}

export function partFor(n: number) {
  return parts.find((p) => p.part === n) ?? null;
}

async function recipients(): Promise<string[]> {
  const sql = getSql();
  const rows = await sql<{ email: string }[]>`
    SELECT DISTINCT lower(email) AS email FROM employees
    WHERE active = 1 AND lower(email) LIKE '%@foretoday.asia' AND NOT coalesce(is_intern, false)
    ORDER BY 1`;
  return rows.map((r) => r.email);
}

/** Sends today's part to everyone who hasn't had it yet. Safe to call any number of times. */
export async function runNewGen(now = new Date()) {
  const { date, hour } = bangkokNow(now);
  const p = parts.find((x) => x.send_on === date);
  if (!p) return { skipped: "no part today", date };
  if (hour < SEND_HOUR_BKK) return { skipped: "before 10:00", date, part: p.part };
  const sql = getSql();
  // One sender at a time (cron + backup trigger may overlap).
  const [{ locked }] = await sql<{ locked: boolean }[]>`SELECT pg_try_advisory_lock(hashtext(${CAMPAIGN})) AS locked`;
  if (!locked) return { skipped: "another run in progress", part: p.part };
  try {
    const done = new Set(
      (await sql<{ email: string }[]>`SELECT email FROM campaign_sends WHERE campaign = ${CAMPAIGN} AND part = ${p.part}`).map((r) => r.email),
    );
    const todo = (await recipients()).filter((e) => !done.has(e));
    const res = await sendMails(
      todo.map((to) => ({ to, subject: p.subject, html: p.html, fromName: FROM })),
      async (to) => {
        await sql`INSERT INTO campaign_sends (campaign, part, email) VALUES (${CAMPAIGN}, ${p.part}, ${to}) ON CONFLICT DO NOTHING`;
      },
    );
    return { part: p.part, already: done.size, sent: res.sent, failed: res.failed };
  } finally {
    await sql`SELECT pg_advisory_unlock(hashtext(${CAMPAIGN}))`;
  }
}

/** Test send of one part to a single address; not recorded, so the real send still goes out. */
export async function sendNewGenTest(n: number, to: string) {
  const p = partFor(n);
  if (!p) throw new Error(`no part ${n}`);
  return sendMails([{ to, subject: `[ทดสอบ] ${p.subject}`, html: p.html, fromName: FROM }]);
}
