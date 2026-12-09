-- Performance 360 people model (owner 2026-12-09):
--   * "หัวหน้า" in the 360 = the line manager in HR (review_manager_id), not the KPI team lead (supervisor_id)
--   * C-Level review their reports but are never reviewed (is_c_level)
--   * Calibration = HR + C-Level (is_hr / is_c_level); everyone else sees only their own + their reports' results
ALTER TABLE employees
  ADD COLUMN IF NOT EXISTS review_manager_id bigint REFERENCES employees(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_c_level boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_hr boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.is_employee_eligible_for_cycle(p_employee_id bigint, p_cycle_id uuid)
 RETURNS boolean LANGUAGE plpgsql STABLE AS $function$
declare
  v_cutoff date; v_hire date; v_active smallint; v_clevel boolean;
begin
  select probation_cutoff_date into v_cutoff from public.review_cycles where id = p_cycle_id;
  select hire_date, active, is_c_level into v_hire, v_active, v_clevel from public.employees where id = p_employee_id;
  if v_active = 0 or v_clevel then return false; end if;
  if v_cutoff is null then return true; end if;
  if v_hire is null then return true; end if;
  return (v_hire + interval '119 days')::date <= v_cutoff;
end;
$function$;

CREATE OR REPLACE FUNCTION public.generate_assignments_for_cycle(p_cycle_id uuid)
 RETURNS integer LANGUAGE plpgsql AS $function$
declare v_count int;
begin
  delete from public.review_assignments where cycle_id = p_cycle_id;

  insert into public.review_assignments (cycle_id, reviewer_id, subject_id, review_type)
  select p_cycle_id, e.id, e.id, 'self' from public.employees e
   where public.is_employee_eligible_for_cycle(e.id, p_cycle_id);

  -- upward: only to managers who are themselves reviewed (C-Level are not)
  insert into public.review_assignments (cycle_id, reviewer_id, subject_id, review_type)
  select p_cycle_id, e.id, e.review_manager_id, 'upward' from public.employees e
   where e.review_manager_id is not null and e.review_manager_id <> e.id
     and public.is_employee_eligible_for_cycle(e.id, p_cycle_id)
     and public.is_employee_eligible_for_cycle(e.review_manager_id, p_cycle_id)
  on conflict do nothing;

  -- downward: the HR line manager, if reviewed this round or a C-Level
  insert into public.review_assignments (cycle_id, reviewer_id, subject_id, review_type)
  select p_cycle_id, e.review_manager_id, e.id, 'downward'
    from public.employees e join public.employees m on m.id = e.review_manager_id
   where e.review_manager_id <> e.id and m.active = 1
     and public.is_employee_eligible_for_cycle(e.id, p_cycle_id)
     and (m.is_c_level or public.is_employee_eligible_for_cycle(m.id, p_cycle_id))
  on conflict do nothing;

  insert into public.review_assignments (cycle_id, reviewer_id, subject_id, review_type)
  select p_cycle_id, ps.peer_id, ps.subject_id, 'peer' from public.peer_selections ps
   where ps.cycle_id = p_cycle_id and ps.peer_id <> ps.subject_id
     and (ps.source = 'manager_pick'
          or (ps.source = 'employee_pick' and not exists (
                select 1 from public.peer_selections m
                 where m.cycle_id = p_cycle_id and m.subject_id = ps.subject_id and m.source = 'manager_pick')))
     and public.is_employee_eligible_for_cycle(ps.peer_id, p_cycle_id)
     and public.is_employee_eligible_for_cycle(ps.subject_id, p_cycle_id)
  on conflict do nothing;

  select count(*) into v_count from public.review_assignments where cycle_id = p_cycle_id;
  return v_count;
end;
$function$;

-- Probation pass date from ForeTeam (HR). Passed on or before the cutoff = eligible, even inside 119 days.
ALTER TABLE employees ADD COLUMN IF NOT EXISTS probation_passed_on date;

CREATE OR REPLACE FUNCTION public.is_employee_eligible_for_cycle(p_employee_id bigint, p_cycle_id uuid)
 RETURNS boolean LANGUAGE plpgsql STABLE AS $function$
declare
  v_cutoff date; v_hire date; v_active smallint; v_clevel boolean; v_passed date;
begin
  select probation_cutoff_date into v_cutoff from public.review_cycles where id = p_cycle_id;
  select hire_date, active, is_c_level, probation_passed_on into v_hire, v_active, v_clevel, v_passed
    from public.employees where id = p_employee_id;
  if v_active = 0 or v_clevel then return false; end if;
  if v_cutoff is null then return true; end if;
  if v_passed is not null and v_passed <= v_cutoff then return true; end if;
  if v_hire is null then return true; end if;
  return (v_hire + interval '119 days')::date <= v_cutoff;
end;
$function$;

-- Interns (HR org_level = 'intern') are left out of the 360 entirely: not reviewed, never reviewers or peers.
ALTER TABLE employees ADD COLUMN IF NOT EXISTS is_intern boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.is_employee_eligible_for_cycle(p_employee_id bigint, p_cycle_id uuid)
 RETURNS boolean LANGUAGE plpgsql STABLE AS $function$
declare
  v_cutoff date; v_hire date; v_active smallint; v_clevel boolean; v_intern boolean; v_passed date;
begin
  select probation_cutoff_date into v_cutoff from public.review_cycles where id = p_cycle_id;
  select hire_date, active, is_c_level, is_intern, probation_passed_on into v_hire, v_active, v_clevel, v_intern, v_passed
    from public.employees where id = p_employee_id;
  if v_active = 0 or v_clevel or v_intern then return false; end if;
  if v_cutoff is null then return true; end if;
  if v_passed is not null and v_passed <= v_cutoff then return true; end if;
  if v_hire is null then return true; end if;
  return (v_hire + interval '119 days')::date <= v_cutoff;
end;
$function$;

-- Only company addresses take part (personal Gmail etc. can't log in to Core P either).
-- hr_id links the Core P row to ForeTeam, so an e-mail fixed in HR follows here.
ALTER TABLE employees ADD COLUMN IF NOT EXISTS hr_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS employees_hr_id_key ON employees (hr_id) WHERE hr_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.is_employee_eligible_for_cycle(p_employee_id bigint, p_cycle_id uuid)
 RETURNS boolean LANGUAGE plpgsql STABLE AS $function$
declare
  v_cutoff date; v_hire date; v_active smallint; v_clevel boolean; v_intern boolean; v_passed date; v_email text;
begin
  select probation_cutoff_date into v_cutoff from public.review_cycles where id = p_cycle_id;
  select hire_date, active, is_c_level, is_intern, probation_passed_on, email
    into v_hire, v_active, v_clevel, v_intern, v_passed, v_email
    from public.employees where id = p_employee_id;
  if v_active = 0 or v_clevel or v_intern then return false; end if;
  if v_email is null or lower(v_email) not like '%@foretoday.asia' then return false; end if;
  if v_cutoff is null then return true; end if;
  if v_passed is not null and v_passed <= v_cutoff then return true; end if;
  if v_hire is null then return true; end if;
  return (v_hire + interval '119 days')::date <= v_cutoff;
end;
$function$;
