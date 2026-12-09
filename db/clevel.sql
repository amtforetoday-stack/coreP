-- C-Level performance (owner 2026-12-09): company sales vs yearly target + Core of the teams each C-Level runs.

CREATE TABLE IF NOT EXISTS company_sales_monthly (
  month_key  text PRIMARY KEY,               -- 'YYYY-MM' by invoice issue date
  amount     numeric NOT NULL,               -- PEAK invoices before VAT (drafts / cancelled left out)
  invoices   int NOT NULL,
  synced_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS clevel_settings (
  year             int PRIMARY KEY,
  sales_target     numeric NOT NULL,         -- 150M
  assess_from      numeric NOT NULL,         -- 90M: assessed on team performance
  bonus_sales_pct  numeric NOT NULL,         -- 0.9 of target for bonus + raise
  team_min_pct     numeric NOT NULL          -- 60 (Core of owned teams)
);
INSERT INTO clevel_settings VALUES (2026, 150000000, 90000000, 0.9, 60) ON CONFLICT (year) DO NOTHING;

-- Which C-Level ran which team, month by month (to_month NULL = still running it).
CREATE TABLE IF NOT EXISTS clevel_team_months (
  employee_id  int NOT NULL REFERENCES employees(id),
  team_id      text NOT NULL,
  from_month   text NOT NULL,
  to_month     text,
  note         text,
  PRIMARY KEY (employee_id, team_id, from_month)
);

-- 2026 seed from Gmail evidence + owner (2026-12-09). Bing 135 · Tee 133 · Win 136 · Peach 137.
INSERT INTO clevel_team_months (employee_id, team_id, from_month, to_month, note) VALUES
  (133, 'ad',               '2026-01', '2026-01', 'PPM ก่อนบิงรับ'),
  (135, 'ad',               '2026-02', NULL,      'PPM eCom ตั้งแต่ ก.พ. · Lead Gen ตั้งแต่ ก.ค. (ก.พ.–มิ.ย. Lead Gen ยังเป็นของตี๋ ยังไม่แยกคน)'),
  (133, 'accounting',       '2026-01', NULL,      NULL),
  (133, 'hr',               '2026-01', NULL,      'HR Recruitment (ส่วน Development เป็นของพีช ยังไม่แยกคน)'),
  (136, 'marketing',        '2026-01', NULL,      NULL),
  (137, 'account',          '2026-01', NULL,      NULL),
  (137, 'creative',         '2026-01', '2026-07', NULL),
  (135, 'creative',         '2026-08', NULL,      'Graphic & Editor'),
  (137, 'influencer',       '2026-01', '2026-08', NULL),
  (135, 'influencer',       '2026-09', NULL,      NULL),
  (137, 'creative_marketer','2026-01', '2026-05', 'Content'),
  (135, 'creative_marketer','2026-06', '2026-08', 'Content'),
  (137, 'creative_marketer','2026-09', NULL,      'Creative Marketing'),
  (137, 'analytics',        '2026-01', NULL,      NULL),
  (135, 'seo',              '2026-01', NULL,      NULL),
  (136, 'sales',            '2026-01', NULL,      'SP / SC')
ON CONFLICT DO NOTHING;

-- Announcement 29 Jun 2026 (management email): bonus + raise for all four C-Levels when
-- revenue ≥ 90M AND gross margin ≥ 46% (P&L) AND Core Performance of own teams ≥ 60%.
ALTER TABLE clevel_settings ADD COLUMN IF NOT EXISTS gross_margin_min numeric NOT NULL DEFAULT 46;
ALTER TABLE clevel_settings ADD COLUMN IF NOT EXISTS gross_margin_actual numeric;      -- % from the P&L, entered by admin
ALTER TABLE clevel_settings ADD COLUMN IF NOT EXISTS gross_margin_as_of text;          -- e.g. 'ม.ค.–ต.ค. 2026'
ALTER TABLE clevel_settings ADD COLUMN IF NOT EXISTS gross_margin_updated_by text;
ALTER TABLE clevel_settings ADD COLUMN IF NOT EXISTS gross_margin_updated_at timestamptz;

-- PPM split (owner 2026-12-09): Lead Gen = Earth's line (HR manager_id), eCom = Praew's line.
-- Tee ran Lead Gen until Jun; Bing runs eCom from Feb and Lead Gen from Jul — still shown as two parts.
ALTER TABLE clevel_team_months ADD COLUMN IF NOT EXISTS scope text;        -- part of the team, e.g. 'Lead Gen'
ALTER TABLE clevel_team_months ADD COLUMN IF NOT EXISTS member_ids int[];  -- only these people count for that part
-- Owner 2026-12-09: Tee = Lead Gen Jan–Jun and eCom Jan only — two parts of one team from the same month,
-- so the key includes the scope.
ALTER TABLE clevel_team_months DROP CONSTRAINT IF EXISTS clevel_team_months_pkey;
CREATE UNIQUE INDEX IF NOT EXISTS clevel_team_months_key ON clevel_team_months (employee_id, team_id, from_month, COALESCE(scope, ''));
DELETE FROM clevel_team_months WHERE team_id = 'ad';
INSERT INTO clevel_team_months (employee_id, team_id, from_month, to_month, scope, member_ids, note) VALUES
  (133, 'ad', '2026-01', '2026-06', 'Lead Gen', '{75,80,88,95,98,104,111,113,129}', 'ทีมเอิร์ธ ก่อนบิงรับ ก.ค.'),
  (133, 'ad', '2026-01', '2026-01', 'eCom', '{99,110,112,128,82,94}', 'ทีมแพรว ก่อนบิงรับ ก.พ.'),
  (135, 'ad', '2026-02', NULL, 'eCom', '{99,110,112,128,82,94}', 'ทีมแพรว'),
  (135, 'ad', '2026-07', NULL, 'Lead Gen', '{75,80,88,95,98,104,111,113,129}', 'ทีมเอิร์ธ · บิงรับตั้งแต่ ก.ค.');

-- Owner 2026-12-09: a team with no KPI in a quarter it was owned (Marketing Q1–Q2, no MAREX tab) scores 0 for that C-Level.
ALTER TABLE clevel_team_months ADD COLUMN IF NOT EXISTS empty_as_zero boolean NOT NULL DEFAULT false;
UPDATE clevel_team_months SET empty_as_zero = true WHERE employee_id = 136 AND team_id = 'marketing';
