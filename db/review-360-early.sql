-- Performance 360: people leaving before results review others early, and are not reviewed (owner 2026-12-09).
-- Strict rules stay: not passed probation / intern / C-Level-as-subject / non-company e-mail → not in at all.
ALTER TABLE employees ADD COLUMN IF NOT EXISTS leaving_on date;

CREATE TABLE IF NOT EXISTS review_early_reviewers (
  cycle_id    uuid   NOT NULL REFERENCES review_cycles(id) ON DELETE CASCADE,
  employee_id bigint NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  due_on      date   NOT NULL,
  opened_at   timestamptz NOT NULL DEFAULT now(),
  opened_by   bigint REFERENCES employees(id) ON DELETE SET NULL,
  emailed_at  timestamptz,
  PRIMARY KEY (cycle_id, employee_id)
);

-- The base rule: may take part in this round at all (as reviewer or subject).
CREATE OR REPLACE FUNCTION public.passes_review_rules(p_employee_id bigint, p_cycle_id uuid)
 RETURNS boolean LANGUAGE plpgsql STABLE AS $function$
declare
  v_cutoff date; v_hire date; v_active smallint; v_clevel boolean; v_intern boolean; v_passed date; v_email text;
begin
  select probation_cutoff_date into v_cutoff from public.review_cycles where id = p_cycle_id;
  select hire_date, active, is_c_level, is_intern, probation_passed_on, email
    into v_hire, v_active, v_clevel, v_intern, v_passed, v_email
    from public.employees where id = p_employee_id;
  if v_active is null or v_active = 0 or v_clevel or v_intern then return false; end if;
  if v_email is null or lower(v_email) not like '%@foretoday.asia' then return false; end if;
  if v_cutoff is null then return true; end if;
  if v_passed is not null and v_passed <= v_cutoff then return true; end if;
  if v_hire is null then return true; end if;
  return (v_hire + interval '119 days')::date <= v_cutoff;
end;
$function$;

-- Leaving on or before the result date → reviews early (if opened), never reviewed.
CREATE OR REPLACE FUNCTION public.is_leaving_for_cycle(p_employee_id bigint, p_cycle_id uuid)
 RETURNS boolean LANGUAGE sql STABLE AS $function$
  select exists (select 1 from public.review_early_reviewers r where r.cycle_id = p_cycle_id and r.employee_id = p_employee_id)
      or exists (select 1 from public.employees e join public.review_cycles c on c.id = p_cycle_id
                  where e.id = p_employee_id and e.leaving_on is not null
                    and e.leaving_on <= coalesce(c.result_on, c.end_date));
$function$;

-- In the main round (reviewed, and reviews on the normal dates).
CREATE OR REPLACE FUNCTION public.is_employee_eligible_for_cycle(p_employee_id bigint, p_cycle_id uuid)
 RETURNS boolean LANGUAGE sql STABLE AS $function$
  select public.passes_review_rules(p_employee_id, p_cycle_id) and not public.is_leaving_for_cycle(p_employee_id, p_cycle_id);
$function$;

-- Keep the forms already opened early for leavers when the main round's forms are (re)built.
CREATE OR REPLACE FUNCTION public.generate_assignments_for_cycle(p_cycle_id uuid)
 RETURNS integer LANGUAGE plpgsql AS $function$
declare v_count int;
begin
  delete from public.review_assignments a where a.cycle_id = p_cycle_id
     and not exists (select 1 from public.review_early_reviewers r where r.cycle_id = p_cycle_id and r.employee_id = a.reviewer_id);

  insert into public.review_assignments (cycle_id, reviewer_id, subject_id, review_type)
  select p_cycle_id, e.id, e.id, 'self' from public.employees e
   where public.is_employee_eligible_for_cycle(e.id, p_cycle_id)
  on conflict do nothing;

  insert into public.review_assignments (cycle_id, reviewer_id, subject_id, review_type)
  select p_cycle_id, e.id, e.review_manager_id, 'upward' from public.employees e
   where e.review_manager_id is not null and e.review_manager_id <> e.id
     and public.is_employee_eligible_for_cycle(e.id, p_cycle_id)
     and public.is_employee_eligible_for_cycle(e.review_manager_id, p_cycle_id)
  on conflict do nothing;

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
