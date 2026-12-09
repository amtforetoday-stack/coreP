import crypto from "crypto";
import { getSql } from "./pg";

/**
 * Google Meet camera data.
 * - meet_events: raw "call_ended" endpoint events from the Admin Reports API
 * - meet_sessions: one row per person per meeting (also seeded from the TATD2026 sheet)
 * Score rule: a meeting passes when camera-on time > 70% of the person's unique time in it, leaving out
 * the time they spent sharing their screen (owner 2026-12-09: "ตัดเวลาแชร์จอออก ของทุกคน").
 * Meetings with only one participant, or under 5 minutes once sharing is left out, are not counted.
 */
export const CAMERA_PASS_RATIO = 0.7;
export const MIN_MEETING_SECONDS = 300;
export const MIN_PARTICIPANTS = 2;

/** Secondary addresses that belong to someone else's main account. */
export const EMAIL_ALIASES: Record<string, string> = {
  "porawee@foretoday.asia": "vichaya@foretoday.asia",
};
const canonical = (email: string) => EMAIL_ALIASES[email.toLowerCase()] ?? email.toLowerCase();

const INTERNAL_DOMAIN = "@foretoday.asia";
const REPORTS_SCOPE = "https://www.googleapis.com/auth/admin.reports.audit.readonly";
/** Also read-only Sheets, so the daily sync can read private sheets the connecting admin can open (PARC 2026). */
export const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets.readonly";
/** And read-only Analytics, for the Marketing team's Organic Traffic (GA4 of foretoday.asia). */
export const ANALYTICS_SCOPE = "https://www.googleapis.com/auth/analytics.readonly";
const TOKEN_KEY = "meet_refresh_token";
const CONNECTED_BY_KEY = "meet_connected_by";
const LAST_SYNC_KEY = "meet_last_sync";

/* ---------------- settings + token encryption ---------------- */

function cipherKey() {
  const secret = process.env.JWT_SECRET ?? "jetray-internal-secret-2026-foretoday";
  return crypto.createHash("sha256").update(`meet-token:${secret}`).digest();
}

export function encrypt(plain: string) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", cipherKey(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64")).join(".");
}

export function decrypt(blob: string) {
  const [iv, tag, enc] = blob.split(".").map((s) => Buffer.from(s, "base64"));
  const d = crypto.createDecipheriv("aes-256-gcm", cipherKey(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
}

export async function getSetting(key: string): Promise<string | null> {
  const rows = await getSql()<{ value: string }[]>`SELECT value FROM app_settings WHERE key = ${key}`;
  return rows[0]?.value ?? null;
}

export async function setSetting(key: string, value: string) {
  await getSql()`
    INSERT INTO app_settings (key, value, updated_at) VALUES (${key}, ${value}, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
  `;
}

export async function saveMeetToken(refreshToken: string, connectedBy: string) {
  await setSetting(TOKEN_KEY, encrypt(refreshToken));
  await setSetting(CONNECTED_BY_KEY, connectedBy);
}

export function meetOAuthScope() {
  return `openid email ${REPORTS_SCOPE} ${SHEETS_SCOPE} ${ANALYTICS_SCOPE}`;
}

export type MeetStatus = {
  connected: boolean;
  connectedBy: string | null;
  lastSync: { at: string; ok: boolean; message: string } | null;
  coverageFrom: string | null;
  coverageTo: string | null;
  sessions: number;
};

export async function meetStatus(): Promise<MeetStatus> {
  const sql = getSql();
  const [token, by, last, [cov]] = await Promise.all([
    getSetting(TOKEN_KEY),
    getSetting(CONNECTED_BY_KEY),
    getSetting(LAST_SYNC_KEY),
    sql<{ a: string | null; b: string | null; n: number }[]>`
      SELECT (min(first_start) AT TIME ZONE 'Asia/Bangkok')::date::text AS a,
             (max(first_start) AT TIME ZONE 'Asia/Bangkok')::date::text AS b,
             count(*)::int AS n
      FROM meet_sessions`,
  ]);
  return {
    connected: !!token,
    connectedBy: by,
    lastSync: last ? JSON.parse(last) : null,
    coverageFrom: cov?.a ?? null,
    coverageTo: cov?.b ?? null,
    sessions: cov?.n ?? 0,
  };
}

/* ---------------- scoring ---------------- */

export type CameraStat = { meetings: number; cameraOn: number };

/** Per-email camera stats for a year (Bangkok time), using the counting rules above. */
export async function cameraStatsByEmail(year: number): Promise<Map<string, CameraStat>> {
  const rows = await getSql()<{ email: string; meetings: number; camera_on: number }[]>`
    SELECT email,
           count(*)::int AS meetings,
           count(*) FILTER (WHERE video_s > ${CAMERA_PASS_RATIO}::float8 * (attended_s - share_s))::int AS camera_on
    FROM meet_sessions
    WHERE first_start >= ${`${year}-01-01T00:00:00+07:00`}::timestamptz
      AND first_start <  ${`${year + 1}-01-01T00:00:00+07:00`}::timestamptz
      AND participants >= ${MIN_PARTICIPANTS}
      AND attended_s - share_s >= ${MIN_MEETING_SECONDS}
    GROUP BY email
  `;
  const map = new Map<string, CameraStat>();
  for (const r of rows) {
    const key = canonical(r.email);
    const prev = map.get(key) ?? { meetings: 0, cameraOn: 0 };
    map.set(key, { meetings: prev.meetings + r.meetings, cameraOn: prev.cameraOn + r.camera_on });
  }
  return map;
}

/* ---------------- sync from the Admin Reports API ---------------- */

type Param = { name: string; value?: string; intValue?: string; boolValue?: boolean };
type Activity = {
  id: { time: string; uniqueQualifier: string };
  actor?: { email?: string };
  events: { name: string; parameters?: Param[] }[];
};

export async function accessToken(): Promise<string> {
  const blob = await getSetting(TOKEN_KEY);
  if (!blob) throw new Error("ยังไม่ได้เชื่อม Google Meet");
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
  if (!res.ok) throw new Error(`ต่ออายุสิทธิ์ Google ไม่สำเร็จ (${j.error ?? res.status}) — กดเชื่อม Google Meet ใหม่`);
  return j.access_token as string;
}

function param(p: Param[] | undefined, name: string) {
  const x = p?.find((q) => q.name === name);
  return x?.value ?? x?.intValue ?? (x?.boolValue !== undefined ? String(x.boolValue) : undefined);
}

function hashKey(s: string) {
  return "x:" + crypto.createHash("sha256").update(s).digest("hex").slice(0, 16);
}

type EventRow = {
  id: string;
  conference_id: string;
  meeting_code: string | null;
  participant_key: string;
  email: string | null;
  display_name: string | null;
  started_at: string;
  ended_at: string;
  duration_s: number;
  video_send_s: number;
  share_send_s: number;
};

function toEventRow(a: Activity): EventRow | null {
  const ev = a.events.find((e) => e.name === "call_ended");
  if (!ev) return null;
  const p = ev.parameters;
  const conference = param(p, "conference_id");
  if (!conference) return null;
  const duration = Number(param(p, "duration_seconds") ?? 0);
  const video = Number(param(p, "video_send_seconds") ?? param(p, "video_send_seconds_duration") ?? 0);
  const share = Number(param(p, "screencast_send_seconds") ?? 0);
  const identifier = (param(p, "identifier") ?? a.actor?.email ?? "").toLowerCase();
  const internal = identifier.endsWith(INTERNAL_DOMAIN);
  const ended = new Date(a.id.time);
  const startTs = Number(param(p, "start_timestamp_seconds") ?? 0);
  const started = startTs > 0 ? new Date(startTs * 1000) : new Date(ended.getTime() - duration * 1000);
  return {
    id: `${a.id.time}#${a.id.uniqueQualifier}`,
    conference_id: conference,
    meeting_code: param(p, "meeting_code") ?? null,
    participant_key: internal ? identifier : hashKey(identifier || param(p, "endpoint_id") || a.id.uniqueQualifier),
    email: internal ? identifier : null,
    display_name: internal ? param(p, "display_name") ?? null : null,
    started_at: started.toISOString(),
    ended_at: ended.toISOString(),
    duration_s: Math.max(0, Math.round(duration)),
    video_send_s: Math.max(0, Math.round(video)),
    share_send_s: Math.max(0, Math.round(share)),
  };
}

async function fetchActivities(token: string, startTime: string, endTime: string): Promise<EventRow[]> {
  const out: EventRow[] = [];
  let pageToken: string | undefined;
  do {
    const qs = new URLSearchParams({ eventName: "call_ended", startTime, endTime, maxResults: "1000" });
    if (pageToken) qs.set("pageToken", pageToken);
    const res = await fetch(
      `https://admin.googleapis.com/admin/reports/v1/activity/users/all/applications/meet?${qs}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const j = await res.json();
    if (!res.ok) throw new Error(`Google Reports API: ${j.error?.message ?? res.status}`);
    for (const a of (j.items ?? []) as Activity[]) {
      const r = toEventRow(a);
      if (r) out.push(r);
    }
    pageToken = j.nextPageToken;
  } while (pageToken);
  return out;
}

/** Rebuild meet_sessions for the given conferences from meet_events. */
async function rebuildSessions(conferenceIds: string[]) {
  const sql = getSql();
  for (let i = 0; i < conferenceIds.length; i += 200) {
    const ids = conferenceIds.slice(i, i + 200);
    const events = await sql<EventRow[]>`
      SELECT id, conference_id, meeting_code, participant_key, email, display_name,
             to_char(started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS started_at,
             to_char(ended_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS ended_at,
             duration_s, video_send_s, share_send_s
      FROM meet_events WHERE conference_id IN ${sql(ids)}
    `;
    const byConf = new Map<string, EventRow[]>();
    for (const e of events) byConf.set(e.conference_id, [...(byConf.get(e.conference_id) ?? []), e]);

    const rows: Record<string, unknown>[] = [];
    for (const [conf, evs] of byConf) {
      const participants = new Set(evs.map((e) => e.participant_key)).size;
      const byPerson = new Map<string, EventRow[]>();
      for (const e of evs) if (e.email) byPerson.set(e.email, [...(byPerson.get(e.email) ?? []), e]);
      for (const [email, mine] of byPerson) {
        // unique attended time = union of connection intervals (multiple devices / rejoins)
        const iv = mine.map((e) => [Date.parse(e.started_at), Date.parse(e.ended_at)]).sort((a, b) => a[0] - b[0]);
        let attended = 0;
        let [cs, ce] = iv[0];
        for (const [s, e] of iv.slice(1)) {
          if (s <= ce) ce = Math.max(ce, e);
          else { attended += ce - cs; [cs, ce] = [s, e]; }
        }
        attended = Math.round((attended + (ce - cs)) / 1000);
        const video = Math.min(mine.reduce((n, e) => n + e.video_send_s, 0), attended);
        const share = Math.min(mine.reduce((n, e) => n + (e.share_send_s ?? 0), 0), attended);
        rows.push({
          conference_id: conf,
          email,
          meeting_code: mine.find((e) => e.meeting_code)?.meeting_code ?? null,
          display_name: mine.find((e) => e.display_name)?.display_name ?? null,
          first_start: new Date(iv[0][0]).toISOString(),
          connections: mine.length,
          attended_s: attended,
          video_s: video,
          share_s: share,
          participants,
          note: mine.length > 1 ? "หลายช่วงการเชื่อมต่อ (รวมเวลาไม่ซ้ำ)" : null,
          source: "api",
        });
      }
    }
    if (rows.length) {
      await sql`
        INSERT INTO meet_sessions ${sql(rows)}
        ON CONFLICT (conference_id, email) DO UPDATE SET
          meeting_code = EXCLUDED.meeting_code, display_name = EXCLUDED.display_name,
          first_start = EXCLUDED.first_start, connections = EXCLUDED.connections,
          attended_s = EXCLUDED.attended_s, video_s = EXCLUDED.video_s, share_s = EXCLUDED.share_s,
          participants = EXCLUDED.participants, note = EXCLUDED.note,
          source = EXCLUDED.source, updated_at = now()
      `;
    }
  }
}

/** Pull new Meet events since the last one stored (Google keeps ~6 months). */
export async function syncMeet(opts: { from?: Date } = {}): Promise<{ events: number; conferences: number; from: string; to: string }> {
  const sql = getSql();
  const now = new Date();
  try {
    const token = await accessToken();
    const [{ last }] = await sql<{ last: string | null }[]>`
      SELECT to_char(max(ended_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS last FROM meet_events`;
    const earliest = new Date(now.getTime() - 180 * 86_400_000);
    // overlap one day so late-arriving events are not missed (inserts are idempotent)
    let from = opts.from ?? (last ? new Date(Date.parse(last) - 86_400_000) : earliest);
    if (from < earliest) from = earliest;
    const to = new Date(now.getTime() - 60_000);

    const events = await fetchActivities(token, from.toISOString(), to.toISOString());
    for (let i = 0; i < events.length; i += 1000) {
      await sql`
        INSERT INTO meet_events ${sql(events.slice(i, i + 1000))}
        ON CONFLICT (id) DO UPDATE SET video_send_s = EXCLUDED.video_send_s, share_send_s = EXCLUDED.share_send_s, started_at = EXCLUDED.started_at,
          duration_s = EXCLUDED.duration_s`;
    }
    const confs = [...new Set(events.map((e) => e.conference_id))];
    await rebuildSessions(confs);

    const result = { events: events.length, conferences: confs.length, from: from.toISOString(), to: to.toISOString() };
    await setSetting(LAST_SYNC_KEY, JSON.stringify({ at: now.toISOString(), ok: true, message: `ดึง ${events.length} รายการ จาก ${confs.length} meeting` }));
    return result;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await setSetting(LAST_SYNC_KEY, JSON.stringify({ at: now.toISOString(), ok: false, message }));
    throw e;
  }
}
