-- Foretoday Core Performance — Supabase schema
-- Run this in Supabase SQL Editor (Dashboard → SQL Editor → New query)

CREATE TABLE IF NOT EXISTS reports (
  id BIGSERIAL PRIMARY KEY,
  team_id TEXT NOT NULL,
  week_start TEXT NOT NULL,
  data_json TEXT NOT NULL,
  author TEXT,
  created_at TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'),
  UNIQUE(team_id, week_start)
);
CREATE INDEX IF NOT EXISTS idx_reports_team ON reports(team_id);
CREATE INDEX IF NOT EXISTS idx_reports_week ON reports(week_start);

CREATE TABLE IF NOT EXISTS employees (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  team_id TEXT NOT NULL,
  supervisor_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
  role TEXT NOT NULL DEFAULT 'staff',
  topics_json TEXT NOT NULL DEFAULT '[]',
  active SMALLINT NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
);
CREATE INDEX IF NOT EXISTS idx_employees_team ON employees(team_id);
CREATE INDEX IF NOT EXISTS idx_employees_supervisor ON employees(supervisor_id);

CREATE TABLE IF NOT EXISTS kpi_actuals (
  id BIGSERIAL PRIMARY KEY,
  employee_id BIGINT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  topic TEXT NOT NULL,
  month_key TEXT NOT NULL,
  value REAL,
  updated_at TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'),
  UNIQUE(employee_id, topic, month_key)
);
CREATE INDEX IF NOT EXISTS idx_kpi_actuals_emp ON kpi_actuals(employee_id);

CREATE TABLE IF NOT EXISTS kpi_targets (
  id BIGSERIAL PRIMARY KEY,
  employee_id BIGINT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  topic TEXT NOT NULL,
  month_key TEXT NOT NULL,
  value REAL,
  updated_at TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'),
  UNIQUE(employee_id, topic, month_key)
);
CREATE INDEX IF NOT EXISTS idx_kpi_targets_emp ON kpi_targets(employee_id);

CREATE TABLE IF NOT EXISTS team_kpi_targets (
  id BIGSERIAL PRIMARY KEY,
  team_id TEXT NOT NULL,
  topic TEXT NOT NULL,
  month_key TEXT NOT NULL,
  value REAL,
  updated_at TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'),
  UNIQUE(team_id, topic, month_key)
);
CREATE INDEX IF NOT EXISTS idx_team_kpi_targets_team ON team_kpi_targets(team_id);

CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  employee_id BIGINT REFERENCES employees(id) ON DELETE SET NULL,
  role TEXT NOT NULL DEFAULT 'employee',
  created_at TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

CREATE TABLE IF NOT EXISTS review_periods (
  id BIGSERIAL PRIMARY KEY,
  period_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
);

CREATE TABLE IF NOT EXISTS reviews_360 (
  id BIGSERIAL PRIMARY KEY,
  period_key TEXT NOT NULL,
  reviewer_id BIGINT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  reviewee_id BIGINT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  relationship TEXT NOT NULL,
  scores_json TEXT NOT NULL DEFAULT '{}',
  overall_score REAL,
  comments TEXT,
  submitted_at TEXT,
  created_at TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'),
  UNIQUE(period_key, reviewer_id, reviewee_id)
);
CREATE INDEX IF NOT EXISTS idx_reviews_reviewee ON reviews_360(reviewee_id, period_key);
CREATE INDEX IF NOT EXISTS idx_reviews_reviewer ON reviews_360(reviewer_id, period_key);

CREATE TABLE IF NOT EXISTS attendance_records (
  id BIGSERIAL PRIMARY KEY,
  employee_id BIGINT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  record_date TEXT NOT NULL,
  type TEXT NOT NULL,
  deduction SMALLINT NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
);
CREATE INDEX IF NOT EXISTS idx_attendance_emp ON attendance_records(employee_id);

CREATE TABLE IF NOT EXISTS performance_scores (
  id BIGSERIAL PRIMARY KEY,
  employee_id BIGINT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  period_key TEXT NOT NULL,
  team_score REAL,
  review_score REAL,
  attendance_score REAL,
  total_score REAL,
  updated_at TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'),
  UNIQUE(employee_id, period_key)
);
