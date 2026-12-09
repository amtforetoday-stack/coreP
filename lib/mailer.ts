import { decrypt, encrypt, getSetting, setSetting } from "./meet";

/**
 * Outgoing e-mail for Performance 360 notices: Gmail API, sent as the Google account HR connected
 * (/api/mail/connect, scope gmail.send only). Nothing is sent while no account is connected.
 */
export const GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";
const TOKEN_KEY = "mail_refresh_token";
const SENDER_KEY = "mail_sender";

export async function saveMailToken(refreshToken: string, sender: string) {
  await setSetting(TOKEN_KEY, encrypt(refreshToken));
  await setSetting(SENDER_KEY, sender);
}

export async function mailStatus(): Promise<{ connected: boolean; sender: string | null }> {
  const [t, s] = await Promise.all([getSetting(TOKEN_KEY), getSetting(SENDER_KEY)]);
  return { connected: !!t, sender: s };
}

async function accessToken(): Promise<string> {
  const blob = await getSetting(TOKEN_KEY);
  if (!blob) throw new Error("ยังไม่ได้เชื่อมอีเมลผู้ส่ง — กด “เชื่อมอีเมลผู้ส่ง” ในหน้าจัดการรอบก่อน");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: decrypt(blob),
      grant_type: "refresh_token",
    }),
  });
  const j = await res.json();
  if (!res.ok || !j.access_token) throw new Error(`ต่ออีเมลผู้ส่งไม่ได้ (${j.error ?? res.status}) — เชื่อมใหม่อีกครั้ง`);
  return j.access_token as string;
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
const b64url = (s: string) => Buffer.from(s, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export type Mail = { to: string; subject: string; html: string };

/** Sends each mail separately (personal content). Returns how many went out and the failures. */
export async function sendMails(
  mails: Mail[],
  onSent?: (to: string) => Promise<void>,
): Promise<{ sent: number; failed: { to: string; error: string }[] }> {
  if (!mails.length) return { sent: 0, failed: [] };
  const token = await accessToken();
  const sender = (await getSetting(SENDER_KEY)) ?? "";
  let sent = 0;
  const failed: { to: string; error: string }[] = [];
  for (const m of mails) {
    const raw = [
      `From: =?UTF-8?B?${b64("Performance 360 · ForeToday")}?= <${sender}>`,
      `To: ${m.to}`,
      `Subject: =?UTF-8?B?${b64(m.subject)}?=`,
      "MIME-Version: 1.0",
      'Content-Type: text/html; charset="UTF-8"',
      "Content-Transfer-Encoding: base64",
      "",
      b64(m.html),
    ].join("\r\n");
    try {
      const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ raw: b64url(raw) }),
      });
      if (res.ok) {
        sent++;
        await onSent?.(m.to);
      }
      else failed.push({ to: m.to, error: `${res.status} ${(await res.text()).slice(0, 160)}` });
    } catch (e) {
      failed.push({ to: m.to, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return { sent, failed };
}
