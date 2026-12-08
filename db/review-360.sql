-- ===========================================================================
-- Core P — Performance 360 (port of the HR review module, migrations
-- 0029–0045 + 0121). Idempotent: safe to run again.
--
-- Core P differences from HR:
--   * employee ids are bigint (employees.id); manager = employees.supervisor_id
--   * no RLS — every permission check lives in server code (lib/review-360.ts,
--     app/performance-360/actions.ts). The functions below have NO auth gate.
--   * eligibility keeps Core P's is_employee_eligible_for_cycle (active = 1 and
--     hire_date + 119 days <= probation cutoff; unknown hire date = eligible).
--   * peers: 5 picks, at most 3 from the subject's own team (employees.team_id);
--     no management-only tier.
--   * score: boss (downward) 60% · reports + peers (upward + peer pooled) 30% ·
--     self 10%; a missing group's weight is shared by the others in proportion.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Columns / tables the HR schema has and Core P's copy lacks
-- ---------------------------------------------------------------------------
alter table public.review_questions
  add column if not exists updated_at timestamptz not null default now();

-- v2 question set (Culture + JD, 2026-12): sections A–E, role questions per job family,
-- behaviour anchors per score / per level, "ไม่ได้เห็น" answers, overall item kept out of the score.
alter table public.review_questions
  add column if not exists code text,
  add column if not exists section text,
  add column if not exists job_family text,
  add column if not exists axis text,
  add column if not exists anchors jsonb not null default '{}'::jsonb,
  add column if not exists scale_kind text not null default 'level',
  add column if not exists counts_in_score boolean not null default true;

create unique index if not exists review_questions_form_code_uidx
  on public.review_questions (form_key, code);

alter table public.review_answers
  add column if not exists not_seen boolean not null default false;

alter table public.employees
  add column if not exists job_family text,
  add column if not exists job_level text,
  add column if not exists job_profile_locked boolean not null default false;

-- Scale wording, editable by admin. kind 'level' = behaviour scale, 'agree' = reports rating their boss.
create table if not exists public.review_scale_labels (
  kind     text not null,
  value    int  not null check (value between 1 and 5),
  label_th text not null,
  hint_th  text not null default '',
  primary key (kind, value)
);
insert into public.review_scale_labels (kind, value, label_th, hint_th) values
  ('level', 1, 'ต่ำกว่าความคาดหวังมาก', 'ต้องมีคนตามหรือแก้ให้บ่อย กระทบทีมหรือลูกค้า'),
  ('level', 2, 'ยังไม่สม่ำเสมอ', 'ทำได้บางครั้ง ยังต้องมีคนช่วยหรือเตือน'),
  ('level', 3, 'ตามความคาดหวัง', 'ทำได้ตามมาตรฐานของระดับตำแหน่งอย่างสม่ำเสมอ (= ดี)'),
  ('level', 4, 'เกินความคาดหวัง', 'เกินมาตรฐานของระดับตัวเองบ่อยครั้ง'),
  ('level', 5, 'เป็นแบบอย่าง', 'ทำได้เหนือระดับตำแหน่งอย่างสม่ำเสมอ คนอื่นเอาไปใช้ต่อ'),
  ('agree', 1, 'ไม่เห็นด้วยอย่างยิ่ง', ''),
  ('agree', 2, 'ไม่เห็นด้วย', ''),
  ('agree', 3, 'เฉย ๆ', ''),
  ('agree', 4, 'เห็นด้วย', ''),
  ('agree', 5, 'เห็นด้วยอย่างยิ่ง', '')
on conflict (kind, value) do nothing;

-- 0045: free-text answers (question_type = 'text') live next to the ratings
alter table public.review_answers
  add column if not exists text_answer text;

-- 0033: provenance marker for auto-matched peer picks
alter table public.peer_selections
  add column if not exists auto_matched boolean not null default false;

create index if not exists peer_selections_cycle_subject_idx
  on public.peer_selections (cycle_id, subject_id);
create index if not exists peer_selections_cycle_peer_idx
  on public.peer_selections (cycle_id, peer_id);
create index if not exists review_assignments_reviewer_idx
  on public.review_assignments (reviewer_id, cycle_id);
create index if not exists review_assignments_subject_idx
  on public.review_assignments (subject_id, cycle_id);
create index if not exists review_answers_assignment_idx
  on public.review_answers (assignment_id);

-- 0033: collaboration pairs (table already exists in Core P — make sure the
-- keys the upload relies on are there)
create table if not exists public.collaboration_pairs (
  id              uuid primary key default gen_random_uuid(),
  person_id       bigint not null references public.employees(id) on delete cascade,
  collaborator_id bigint not null references public.employees(id) on delete cascade,
  score           numeric not null default 0,
  created_by      bigint references public.employees(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create unique index if not exists collaboration_pairs_pair_uidx
  on public.collaboration_pairs (person_id, collaborator_id);
create index if not exists collaboration_pairs_person_idx
  on public.collaboration_pairs (person_id);
create index if not exists collaboration_pairs_collaborator_idx
  on public.collaboration_pairs (collaborator_id);
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'collab_not_self') then
    alter table public.collaboration_pairs
      add constraint collab_not_self check (person_id <> collaborator_id);
  end if;
end $$;

-- 0045: override audit trail
create table if not exists public.review_answer_overrides (
  id         uuid primary key default gen_random_uuid(),
  answer_id  uuid not null references public.review_answers(id) on delete cascade,
  old_rating int,
  new_rating int,
  reason     text,
  changed_by bigint references public.employees(id) on delete set null,
  changed_at timestamptz not null default now()
);
create index if not exists review_answer_overrides_answer_idx
  on public.review_answer_overrides (answer_id);

-- 0029 + 0121: job descriptions (fed to the AI comment check). Core P has no
-- org_level, so a JD is keyed by job title alone.
create table if not exists public.job_descriptions (
  id               uuid primary key default gen_random_uuid(),
  job_title        text not null,
  description      text not null,
  responsibilities text not null default '',
  requirements     text not null default '',
  active           boolean not null default true,
  created_by       bigint references public.employees(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create unique index if not exists job_descriptions_title_uidx
  on public.job_descriptions (lower(job_title));

-- ---------------------------------------------------------------------------
-- 2. Effective rating (0042): 1, 4 or 5 with a blank comment counts as 3
-- ---------------------------------------------------------------------------
create or replace function public.compute_answer_effective()
returns trigger
language plpgsql
as $$
begin
  if new.rating is null then
    new.effective_rating := null;
  elsif new.rating in (1, 4, 5)
        and coalesce(nullif(btrim(new.comment), ''), '') = '' then
    new.effective_rating := 3;
  else
    new.effective_rating := new.rating;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_compute_answer_effective on public.review_answers;
create trigger trg_compute_answer_effective
  before insert or update on public.review_answers
  for each row execute function public.compute_answer_effective();

-- ---------------------------------------------------------------------------
-- 3. Peer pick count (0030) — how many subjects picked this peer
-- ---------------------------------------------------------------------------
create or replace function public.peer_pick_count(p_cycle_id uuid, p_peer_id bigint)
returns int
language sql
stable
as $$
  select count(*)::int
    from public.peer_selections
   where cycle_id = p_cycle_id and peer_id = p_peer_id and source = 'employee_pick'
$$;

-- ---------------------------------------------------------------------------
-- 4. Assignments at the in_review boundary (0031). Idempotent (delete +
--    rebuild). Peers come from the manager's curated picks; a subject nobody
--    curated falls back to their own picks so they still get peer reviews.
-- ---------------------------------------------------------------------------
create or replace function public.generate_assignments_for_cycle(p_cycle_id uuid)
returns int
language plpgsql
as $$
declare v_count int;
begin
  delete from public.review_assignments where cycle_id = p_cycle_id;

  insert into public.review_assignments (cycle_id, reviewer_id, subject_id, review_type)
  select p_cycle_id, e.id, e.id, 'self'
    from public.employees e
   where public.is_employee_eligible_for_cycle(e.id, p_cycle_id);

  insert into public.review_assignments (cycle_id, reviewer_id, subject_id, review_type)
  select p_cycle_id, e.id, e.supervisor_id, 'upward'
    from public.employees e
   where e.supervisor_id is not null and e.supervisor_id <> e.id
     and public.is_employee_eligible_for_cycle(e.id, p_cycle_id)
     and public.is_employee_eligible_for_cycle(e.supervisor_id, p_cycle_id)
  on conflict do nothing;

  insert into public.review_assignments (cycle_id, reviewer_id, subject_id, review_type)
  select p_cycle_id, e.supervisor_id, e.id, 'downward'
    from public.employees e
   where e.supervisor_id is not null and e.supervisor_id <> e.id
     and public.is_employee_eligible_for_cycle(e.id, p_cycle_id)
     and public.is_employee_eligible_for_cycle(e.supervisor_id, p_cycle_id)
  on conflict do nothing;

  insert into public.review_assignments (cycle_id, reviewer_id, subject_id, review_type)
  select p_cycle_id, ps.peer_id, ps.subject_id, 'peer'
    from public.peer_selections ps
   where ps.cycle_id = p_cycle_id
     and ps.peer_id <> ps.subject_id
     and (
       ps.source = 'manager_pick'
       or (ps.source = 'employee_pick' and not exists (
             select 1 from public.peer_selections m
              where m.cycle_id = p_cycle_id and m.subject_id = ps.subject_id
                and m.source = 'manager_pick'))
     )
     and public.is_employee_eligible_for_cycle(ps.peer_id, p_cycle_id)
     and public.is_employee_eligible_for_cycle(ps.subject_id, p_cycle_id)
  on conflict do nothing;

  select count(*) into v_count from public.review_assignments where cycle_id = p_cycle_id;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Summaries (0038 + 0044): per lens, per question, weighted overall.
--    Overrides win. Idempotent.
-- ---------------------------------------------------------------------------
create or replace function public._recompute_cycle_summaries(p_cycle_id uuid)
returns int
language plpgsql
as $$
declare v_count int;
begin
  delete from public.review_summaries where cycle_id = p_cycle_id;

  insert into public.review_summaries (
    cycle_id, subject_id, overall_score, per_competency, per_review_type, computed_at
  )
  with base as (
    select ra.subject_id, ra.review_type, ans.question_id,
           coalesce(ans.override_rating, ans.effective_rating) as er
      from public.review_assignments ra
      join public.review_answers ans on ans.assignment_id = ra.id
      join public.review_questions q on q.id = ans.question_id
     where ra.cycle_id = p_cycle_id
       and ra.submitted_at is not null
       and q.counts_in_score
       and coalesce(ans.override_rating, ans.effective_rating) is not null
  ),
  type_avgs as (
    select subject_id, review_type, avg(er)::numeric as a from base group by 1, 2
  ),
  grp_avgs as (
    select subject_id,
           case when review_type = 'self' then 'self'
                when review_type = 'downward' then 'boss' else 'others' end as grp,
           avg(er)::numeric as a
      from base group by 1, 2
  ),
  overall as (
    select subject_id,
           round(sum(a * case grp when 'boss' then 0.60 when 'others' then 0.30 else 0.10 end)
                 / nullif(sum(case grp when 'boss' then 0.60 when 'others' then 0.30 else 0.10 end), 0), 2) as o
      from grp_avgs group by 1
  ),
  per_q as (
    select subject_id, jsonb_object_agg(question_id::text, round(a, 2)) as j
      from (select subject_id, question_id, avg(er)::numeric as a from base group by 1, 2) q
     group by 1
  ),
  per_type as (
    select subject_id, jsonb_object_agg(review_type::text, round(a, 2)) as j
      from type_avgs group by 1
  )
  select p_cycle_id, o.subject_id, o.o,
         coalesce(pq.j, '{}'::jsonb), coalesce(pt.j, '{}'::jsonb), now()
    from overall o
    left join per_q pq on pq.subject_id = o.subject_id
    left join per_type pt on pt.subject_id = o.subject_id;

  select count(*) into v_count from public.review_summaries where cycle_id = p_cycle_id;
  return v_count;
end;
$$;

create or replace function public.compute_cycle_summaries(p_cycle_id uuid)
returns int
language sql
as $$ select public._recompute_cycle_summaries(p_cycle_id) $$;

-- ---------------------------------------------------------------------------
-- 6. Leadership override of one answer (0044 + 0045), logged, then recompute.
--    p_rating null = clear the override. Caller must be checked in app code.
-- ---------------------------------------------------------------------------
create or replace function public.override_answer_rating(
  p_answer_id uuid, p_rating int, p_reason text, p_by bigint
)
returns void
language plpgsql
as $$
declare
  v_cycle uuid; v_raw int; v_curr int;
begin
  if p_rating is not null and (p_rating < 1 or p_rating > 5) then
    raise exception 'Rating must be an integer 1-5.';
  end if;

  select ra.cycle_id, a.rating, a.override_rating into v_cycle, v_raw, v_curr
    from public.review_answers a
    join public.review_assignments ra on ra.id = a.assignment_id
   where a.id = p_answer_id;
  if v_cycle is null then raise exception 'Answer not found.'; end if;

  if p_rating is distinct from v_curr then
    insert into public.review_answer_overrides (answer_id, old_rating, new_rating, reason, changed_by)
    values (p_answer_id, coalesce(v_curr, v_raw), p_rating,
            nullif(btrim(coalesce(p_reason, '')), ''), p_by);
  end if;

  update public.review_answers
     set override_rating = p_rating,
         override_reason = nullif(btrim(coalesce(p_reason, '')), ''),
         override_by     = case when p_rating is null then null else p_by end,
         override_at     = case when p_rating is null then null else now() end
   where id = p_answer_id;

  perform public._recompute_cycle_summaries(v_cycle);
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Live preview (0043) — running scores + reviewer quality, submitted only
-- ---------------------------------------------------------------------------
create or replace function public.review_live_subject_scores(p_cycle_id uuid)
returns table (
  subject_id bigint, reviewers_done int, self_avg numeric, downward_avg numeric,
  upward_avg numeric, peer_avg numeric, overall numeric
)
language sql
stable
as $$
  with base as (
    select ra.subject_id as sid, ra.review_type as rt, ra.reviewer_id as rid,
           coalesce(ans.override_rating, ans.effective_rating) as er
      from public.review_assignments ra
      join public.review_answers ans on ans.assignment_id = ra.id
      join public.review_questions q on q.id = ans.question_id
     where ra.cycle_id = p_cycle_id
       and ra.submitted_at is not null
       and q.counts_in_score
       and coalesce(ans.override_rating, ans.effective_rating) is not null
  ),
  lens as (select sid, rt, avg(er)::numeric as a from base group by 1, 2),
  grp as (
    select sid,
           case when rt = 'self' then 'self' when rt = 'downward' then 'boss' else 'others' end as g,
           avg(er)::numeric as a
      from base group by 1, 2
  ),
  ov as (
    select sid,
           round(sum(a * case g when 'boss' then 0.6 when 'others' then 0.3 else 0.1 end)
               / nullif(sum(case g when 'boss' then 0.6 when 'others' then 0.3 else 0.1 end), 0), 2) as o
      from grp group by 1
  ),
  dn as (select sid, count(distinct rid)::int as n from base group by 1)
  select dn.sid, dn.n,
         round((select a from lens where lens.sid = dn.sid and lens.rt = 'self'), 2),
         round((select a from lens where lens.sid = dn.sid and lens.rt = 'downward'), 2),
         round((select a from lens where lens.sid = dn.sid and lens.rt = 'upward'), 2),
         round((select a from lens where lens.sid = dn.sid and lens.rt = 'peer'), 2),
         ov.o
    from dn left join ov on ov.sid = dn.sid
$$;

create or replace function public.review_live_reviewer_quality(p_cycle_id uuid)
returns table (
  reviewer_id bigint, forms_submitted int, avg_given numeric, min_given int,
  max_given int, comment_count int, scale_count int
)
language sql
stable
as $$
  select ra.reviewer_id,
         count(distinct ra.id)::int,
         round(avg(ans.rating), 2),
         min(ans.rating)::int,
         max(ans.rating)::int,
         (count(*) filter (where btrim(coalesce(ans.comment, '')) <> ''))::int,
         count(ans.rating)::int
    from public.review_assignments ra
    join public.review_answers ans on ans.assignment_id = ra.id
   where ra.cycle_id = p_cycle_id
     and ra.submitted_at is not null
     and ans.rating is not null
   group by ra.reviewer_id
$$;

-- ---------------------------------------------------------------------------
-- 8. Peer auto-match from collaboration data (0034), run at activation.
--    Top-5 collaborators per eligible subject that has data; a peer can be
--    picked by at most 5 subjects; at most 3 picks from the subject's own team.
--    Only manages auto_matched rows; subjects without data pick manually.
-- ---------------------------------------------------------------------------
create or replace function public.auto_match_peers_for_cycle(p_cycle_id uuid)
returns int
language plpgsql
as $$
declare
  v_subject record; v_collab record;
  v_count int := 0; v_assigned int; v_same int;
begin
  delete from public.peer_selections where cycle_id = p_cycle_id and auto_matched = true;

  for v_subject in
    select e.id, e.team_id
      from public.employees e
     where public.is_employee_eligible_for_cycle(e.id, p_cycle_id)
       and exists (select 1 from public.collaboration_pairs cp
                    where cp.person_id = e.id or cp.collaborator_id = e.id)
       and not exists (select 1 from public.peer_selections ps
                        where ps.cycle_id = p_cycle_id and ps.subject_id = e.id
                          and ps.source = 'employee_pick')
     order by e.id
  loop
    v_assigned := 0; v_same := 0;
    for v_collab in
      with edges as (
        select case when cp.person_id = v_subject.id then cp.collaborator_id else cp.person_id end as other_id,
               cp.score
          from public.collaboration_pairs cp
         where cp.person_id = v_subject.id or cp.collaborator_id = v_subject.id
      ),
      best as (select other_id, max(score) as score from edges group by other_id)
      select b.other_id, e2.team_id, e2.name
        from best b join public.employees e2 on e2.id = b.other_id
       where b.other_id <> v_subject.id
         and public.is_employee_eligible_for_cycle(b.other_id, p_cycle_id)
       order by b.score desc, e2.name asc
    loop
      exit when v_assigned >= 5;
      if v_collab.team_id is not distinct from v_subject.team_id and v_same >= 3 then continue; end if;
      if public.peer_pick_count(p_cycle_id, v_collab.other_id) >= 5 then continue; end if;

      insert into public.peer_selections (cycle_id, subject_id, peer_id, source, auto_matched)
      values (p_cycle_id, v_subject.id, v_collab.other_id, 'employee_pick', true)
      on conflict (cycle_id, subject_id, peer_id, source) do nothing;

      v_assigned := v_assigned + 1;
      if v_collab.team_id is not distinct from v_subject.team_id then v_same := v_same + 1; end if;
    end loop;
    if v_assigned > 0 then v_count := v_count + 1; end if;
  end loop;
  return v_count;
end;
$$;
