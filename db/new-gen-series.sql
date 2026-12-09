-- "Core Performance - New Gen" announcement series (7 parts, 10:00 Bangkok, weekdays 10–18 Dec 2026).
-- One row per (part, email) once it is sent, so any re-trigger never sends twice.
CREATE TABLE IF NOT EXISTS campaign_sends (
  campaign text NOT NULL,
  part int NOT NULL,
  email text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (campaign, part, email)
);

-- Exact 10:00 trigger (Vercel Hobby cron may fire anywhere in the hour; this one is on the minute).
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;
SELECT cron.schedule('new-gen-10am', '0 3 * * 1-5',
  $$SELECT net.http_get('https://360.foretoday.asia/api/cron/new-gen', timeout_milliseconds := 120000)$$);
-- After 18 Dec 2026: SELECT cron.unschedule('new-gen-10am');
