import { getSql } from "@/lib/pg";
import { sendMails } from "@/lib/mailer";
import MAIL from "./mail.json";

/**
 * One-off announcement: 360.foretoday.asia launch + "fill Jan–Nov KPI by 18 Dec" (owner 2026-12-09).
 * Sent Thu 10 Dec 2026 at 11:00 Bangkok to the same people as the New Gen series
 * (active @foretoday.asia staff, no interns). HTML built by Desktop/Code /new-gen-emails/launch.py.
 */
const M = MAIL as { campaign: string; send_on: string; hour: number; subject: string; html: string };
const FROM = "ForeToday People Team";

function bangkokNow(now = new Date()) {
  const t = new Date(now.getTime() + 7 * 3600_000);
  return { date: t.toISOString().slice(0, 10), hour: t.getUTCHours() };
}

async function recipients(): Promise<string[]> {
  const rows = await getSql()<{ email: string }[]>`
    SELECT DISTINCT lower(email) AS email FROM employees
    WHERE active = 1 AND lower(email) LIKE '%@foretoday.asia' AND NOT coalesce(is_intern, false)
    ORDER BY 1`;
  return rows.map((r) => r.email);
}

/** Sends on the scheduled day from the scheduled hour, once per person. Safe to call any number of times. */
export async function runLaunch360(now = new Date()) {
  const { date, hour } = bangkokNow(now);
  if (date !== M.send_on) return { skipped: "not the send day", date };
  if (hour < M.hour) return { skipped: `before ${M.hour}:00`, date };
  const sql = getSql();
  const [{ locked }] = await sql<{ locked: boolean }[]>`SELECT pg_try_advisory_lock(hashtext(${M.campaign})) AS locked`;
  if (!locked) return { skipped: "another run in progress" };
  try {
    const done = new Set(
      (await sql<{ email: string }[]>`SELECT email FROM campaign_sends WHERE campaign = ${M.campaign} AND part = 1`).map((r) => r.email),
    );
    const todo = (await recipients()).filter((e) => !done.has(e));
    const res = await sendMails(
      todo.map((to) => ({ to, subject: M.subject, html: M.html, fromName: FROM })),
      async (to) => {
        await sql`INSERT INTO campaign_sends (campaign, part, email) VALUES (${M.campaign}, 1, ${to}) ON CONFLICT DO NOTHING`;
      },
    );
    return { already: done.size, sent: res.sent, failed: res.failed };
  } finally {
    await sql`SELECT pg_advisory_unlock(hashtext(${M.campaign}))`;
  }
}

/** Test send to one address; not recorded, so the real send still goes out. */
export async function sendLaunch360Test(to: string) {
  return sendMails([{ to, subject: `[ทดสอบ] ${M.subject}`, html: M.html, fromName: FROM }]);
}
