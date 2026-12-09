-- Performance 360: HR-dated steps, e-mail notices, calibration (HR + C-level), result release.
ALTER TABLE review_cycles
  ADD COLUMN IF NOT EXISTS announce_on date,
  ADD COLUMN IF NOT EXISTS curate_on date,
  ADD COLUMN IF NOT EXISTS review_on date,
  ADD COLUMN IF NOT EXISTS review_due date,
  ADD COLUMN IF NOT EXISTS result_on date,
  ADD COLUMN IF NOT EXISTS calibrated_at timestamptz,
  ADD COLUMN IF NOT EXISTS calibrated_by text,
  ADD COLUMN IF NOT EXISTS results_released_at timestamptz,
  ADD COLUMN IF NOT EXISTS hr_synced_at timestamptz;

CREATE TABLE IF NOT EXISTS review_cycle_steps (
  cycle_id uuid NOT NULL REFERENCES review_cycles(id) ON DELETE CASCADE,
  step text NOT NULL,
  done_at timestamptz NOT NULL DEFAULT now(),
  done_by text,
  emailed int NOT NULL DEFAULT 0,
  failed int NOT NULL DEFAULT 0,
  note text,
  PRIMARY KEY (cycle_id, step)
);

CREATE TABLE IF NOT EXISTS review_calibrations (
  cycle_id uuid NOT NULL REFERENCES review_cycles(id) ON DELETE CASCADE,
  subject_id bigint NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  final_score numeric(4,2) NOT NULL CHECK (final_score BETWEEN 1 AND 5),
  reason text NOT NULL,
  updated_by text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cycle_id, subject_id)
);

-- A step that could not run yet keeps its last error (done_at stays NULL until it succeeds).
ALTER TABLE review_cycle_steps ALTER COLUMN done_at DROP NOT NULL, ALTER COLUMN done_at DROP DEFAULT;
ALTER TABLE review_cycle_steps ADD COLUMN IF NOT EXISTS last_error text, ADD COLUMN IF NOT EXISTS tried_at timestamptz;

-- Who already got a step's e-mail: a retry (timeout, Gmail error) only sends to the rest.
CREATE TABLE IF NOT EXISTS review_step_mails (
  cycle_id uuid NOT NULL REFERENCES review_cycles(id) ON DELETE CASCADE,
  step text NOT NULL,
  email text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cycle_id, step, email)
);
