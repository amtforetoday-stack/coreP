-- Placements made outside ForeTalent that count toward HR Recruiting Rate (owner 2026-12-09):
-- Publicis / Starcom freelancers — each is a request filled on time in its start month.
CREATE TABLE IF NOT EXISTS talent_extra_hires (
  id          text PRIMARY KEY,
  client      text NOT NULL,
  position    text NOT NULL,
  started_on  date NOT NULL,
  note        text
);
INSERT INTO talent_extra_hires (id, client, position, started_on, note) VALUES
-- Owner 2026-12-09: Q1 hires made before ForeTalent (started 9 Mar 2026) count too (HR hire dates).
  ('hr-2026q1-tum',    'ForeToday', 'Performance Marketer',        '2026-01-05', 'Tum · จ้างก่อนใช้ ForeTalent'),
  ('hr-2026q1-raemi',  'ForeToday', 'Account Manager',             '2026-01-05', 'Raemi · จ้างก่อนใช้ ForeTalent'),
  ('hr-2026q1-third',  'ForeToday', 'Performance Marketer',        '2026-01-19', 'Third · จ้างก่อนใช้ ForeTalent'),
  ('hr-2026q1-rak',    'ForeToday', 'Cameraman',                   '2026-02-02', 'รักษ์ · จ้างก่อนใช้ ForeTalent'),
  ('hr-2026q1-praew',  'ForeToday', 'Senior Performance Marketer', '2026-03-09', 'แพรว · ไม่อยู่ใน ForeTalent'),
  ('hr-2026q1-best',   'ForeToday', 'Influencer Marketer',         '2026-03-23', 'เบสท์ · ไม่อยู่ใน ForeTalent'),
  ('starcom-samsung-mo1-1', 'Starcom', 'Samsung Media Optimizer 1', '2026-06-24', 'Noppavit'),
  ('starcom-samsung-mo2-1', 'Starcom', 'Samsung Media Optimizer 2', '2026-06-24', 'Ainthika'),
  ('starcom-samsung-mo3-1', 'Starcom', 'Samsung Media Optimizer 3', '2026-06-24', 'Pakawat'),
  ('starcom-samsung-mo3-2', 'Starcom', 'Samsung Media Optimizer 3', '2026-07-01', 'Methis (แทน Pakawat)'),
  ('starcom-samsung-mo1-2', 'Starcom', 'Samsung Media Optimizer 1', '2026-08-24', 'Surasak (แทน Noppavit)'),
  ('starcom-samsung-mo3-3', 'Starcom', 'Samsung Media Optimizer 3', '2026-08-24', 'Raemi (ย้ายจาก AM)'),
  ('publicis-mo4',          'Publicis', 'Media Optimizer 4',       '2026-09-24', 'Yuttapichai'),
  ('publicis-mo5',          'Publicis', 'Media Optimizer 5',       '2026-09-24', 'Naruebet'),
  ('publicis-se1',          'Publicis', 'Social Executive 1',      '2026-09-24', 'Nichapon'),
  ('publicis-se2',          'Publicis', 'Social Executive 2',      '2026-09-24', 'Patthamaporn'),
  ('publicis-ecom1',        'Publicis', 'E-Commerce Specialist 1', '2026-09-24', 'Chanchol'),
  ('publicis-ecom2',        'Publicis', 'E-Commerce Specialist 2', '2026-09-24', 'Sirirat'),
  ('publicis-senior-perf',  'Publicis', 'Senior Performance Specialist', '2026-10-22', 'ไม่ระบุชื่อในเมล')
ON CONFLICT (id) DO NOTHING;
-- Raemi (Samsung MO3 from 24 Aug, extended 9 Nov): ForeToday staff moved to the project; owner 2026-12-09 counts it as a hire.
