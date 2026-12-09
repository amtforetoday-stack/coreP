-- Google Meet camera data (Team Attendance camera score)
create table if not exists meet_events (
  id text primary key,                 -- Reports API activity id (time + uniqueQualifier)
  conference_id text not null,
  meeting_code text,
  participant_key text not null,       -- email for internal users, hashed id for others
  email text,                          -- only @foretoday.asia
  display_name text,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  duration_s int not null,
  video_send_s int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists meet_events_conf_idx on meet_events (conference_id);
create index if not exists meet_events_end_idx on meet_events (ended_at);

-- One row per person per meeting (internal emails only)
create table if not exists meet_sessions (
  conference_id text not null,
  email text not null,
  meeting_code text,
  display_name text,
  first_start timestamptz not null,
  connections int not null,
  attended_s int not null,             -- unique time in the meeting
  video_s int not null,                -- camera-on time, capped at attended_s
  participants int not null,           -- distinct people in the meeting (incl. external)
  note text,
  source text not null,                -- 'sheet' | 'api'
  updated_at timestamptz not null default now(),
  primary key (conference_id, email)
);
create index if not exists meet_sessions_email_idx on meet_sessions (email, first_start);

create table if not exists app_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

-- server-only tables: RLS on, no policies (blocks the public REST API)
alter table meet_events enable row level security;
alter table meet_sessions enable row level security;
alter table app_settings enable row level security;

-- 2026-12-09: screen-share (presenting) time. Owner rule: time spent sharing the screen is left out
-- of the camera check for everyone — pass = video_s > 70% of (attended_s − share_s).
alter table meet_events add column if not exists share_send_s int not null default 0;
alter table meet_sessions add column if not exists share_s int not null default 0;
