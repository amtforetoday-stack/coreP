import { getSql } from "@/lib/pg";
import { sendMails } from "@/lib/mailer";
import MAILS from "./mail.json";

/**
 * One-off announcements on Thu 10 Dec 2026 (owner 2026-12-09), to the same people as the New Gen series
 * (active @foretoday.asia staff, no interns):
 *  • 11:00 launch-360-2026-12 — 360.foretoday.asia launch + "fill Jan–Nov KPI in the sheet by 18 Dec"
 *  • 11:11 rules-360-2026-12 — how Performance is counted + how to fill data
 * HTML built by Desktop/Code /new-gen-emails/launch.py and rules.py.
 */
type Mail = { campaign: string; send_on: string; hour: number; minute: number; subject: string; html: string };
const LIST = MAILS as Mail[];
const FROM = "ForeToday People Team";

function bangkokNow(now = new Date()) {
  const t = new Date(now.getTime() + 7 * 3600_000);
  return { date: t.toISOString().slice(0, 10), mins: t.getUTCHours() * 60 + t.getUTCMinutes() };
}

async function recipients(): Promise<string[]> {
  const rows = await getSql()<{ email: string }[]>`
    SELECT DISTINCT lower(email) AS email FROM employees
    WHERE active = 1 AND lower(email) LIKE '%@foretoday.asia' AND NOT coalesce(is_intern, false)
    ORDER BY 1`;
  return rows.map((r) => r.email);
}

async function sendOne(m: Mail) {
  const sql = getSql();
  const [{ locked }] = await sql<{ locked: boolean }[]>`SELECT pg_try_advisory_lock(hashtext(${m.campaign})) AS locked`;
  if (!locked) return { campaign: m.campaign, skipped: "another run in progress" };
  try {
    const done = new Set(
      (await sql<{ email: string }[]>`SELECT email FROM campaign_sends WHERE campaign = ${m.campaign} AND part = 1`).map((r) => r.email),
    );
    const todo = (await recipients()).filter((e) => !done.has(e));
    const res = await sendMails(
      todo.map((to) => ({ to, subject: m.subject, html: m.html, fromName: FROM })),
      async (to) => {
        await sql`INSERT INTO campaign_sends (campaign, part, email) VALUES (${m.campaign}, 1, ${to}) ON CONFLICT DO NOTHING`;
      },
    );
    return { campaign: m.campaign, already: done.size, sent: res.sent, failed: res.failed };
  } finally {
    await sql`SELECT pg_advisory_unlock(hashtext(${m.campaign}))`;
  }
}

/** Sends every mail that is due today (in list order), once per person. Safe to call any number of times. */
export async function runLaunch360(now = new Date()) {
  const { date, mins } = bangkokNow(now);
  const due = LIST.filter((m) => m.send_on === date && mins >= m.hour * 60 + m.minute);
  if (!due.length) return { skipped: "nothing due", date };
  const out = [];
  for (const m of due) out.push(await sendOne(m));
  return out;
}

/** Test send of one mail (0 = launch, 1 = rules) to one address; not recorded. */
export async function sendLaunch360Test(to: string, i = 0) {
  const m = LIST[i];
  return sendMails([{ to, subject: `[ทดสอบ] ${m.subject}`, html: m.html, fromName: FROM }]);
}
