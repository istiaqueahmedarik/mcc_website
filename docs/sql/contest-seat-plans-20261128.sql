begin;

-- Track 1 (#93): Lab seat templates, contest seat plans, and seat assignments.
-- Manual rollout required before merging to master (auto-CD does not run SQL).

create table if not exists public.lab_seat_templates (
  id uuid primary key default gen_random_uuid(),
  lab_code text not null unique check (lab_code in ('MMG', 'IC')),
  lab_name text not null check (char_length(btrim(lab_name)) between 1 and 120),
  total_pcs integer not null check (total_pcs > 0),
  layout jsonb not null check (jsonb_typeof(layout) = 'object'),
  fixed_pcs integer[] not null check (cardinality(fixed_pcs) > 0),
  updated_at timestamptz not null default now()
);

-- Create contest_seat_plans and contest_seat_assignments with FK types matched
-- dynamically to public.custom_contests(id) and public.team_collection_teams(id).
do $$
declare
  v_contest_id_type text;
  v_team_id_type text;
begin
  select format_type(a.atttypid, a.atttypmod)
  into v_contest_id_type
  from pg_attribute a
  join pg_class c on c.oid = a.attrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname = 'custom_contests'
    and a.attname = 'id'
    and a.attnum > 0
    and not a.attisdropped;

  if v_contest_id_type is null then
    raise exception 'public.custom_contests(id) must exist before applying contest-seat-plans migration';
  end if;

  select format_type(a.atttypid, a.atttypmod)
  into v_team_id_type
  from pg_attribute a
  join pg_class c on c.oid = a.attrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname = 'team_collection_teams'
    and a.attname = 'id'
    and a.attnum > 0
    and not a.attisdropped;

  if v_team_id_type is null then
    raise exception 'public.team_collection_teams(id) must exist before applying contest-seat-plans migration';
  end if;

  execute format(
    $sql$
      create table if not exists public.contest_seat_plans (
        id uuid primary key default gen_random_uuid(),
        contest_id %s not null unique references public.custom_contests(id) on delete cascade,
        mode text not null check (mode in ('individual', 'team')),
        labs text[] not null check (
          cardinality(labs) between 1 and 2
          and labs <@ array['MMG', 'IC']::text[]
        ),
        team_collection_id uuid null references public.team_collections(id) on delete set null,
        created_by uuid null references public.users(id) on delete set null,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      )
    $sql$,
    v_contest_id_type
  );

  execute format(
    $sql$
      create table if not exists public.contest_seat_assignments (
        id uuid primary key default gen_random_uuid(),
        seat_plan_id uuid not null references public.contest_seat_plans(id) on delete cascade,
        lab_code text not null check (lab_code in ('MMG', 'IC')),
        pc_number integer not null check (pc_number > 0),
        mist_id text null,
        team_id %s null references public.team_collection_teams(id) on delete set null,
        team_title text null,
        access_role text not null default 'write' check (access_role in ('write', 'read_only')),
        constraint contest_seat_assignments_seat_unique unique (seat_plan_id, lab_code, pc_number),
        constraint contest_seat_assignments_assignee_check check (
          mist_id is not null
          or team_id is not null
          or team_title is not null
        )
      )
    $sql$,
    v_team_id_type
  );
end $$;

-- Foreign key & lookup indexes
create index if not exists contest_seat_plans_team_collection_idx
  on public.contest_seat_plans (team_collection_id)
  where team_collection_id is not null;

create index if not exists contest_seat_plans_created_by_idx
  on public.contest_seat_plans (created_by)
  where created_by is not null;

create index if not exists contest_seat_assignments_team_id_idx
  on public.contest_seat_assignments (team_id)
  where team_id is not null;

create index if not exists contest_seat_assignments_plan_mist_idx
  on public.contest_seat_assignments (seat_plan_id, lower(btrim(mist_id)))
  where mist_id is not null;

create index if not exists contest_seat_assignments_plan_team_title_idx
  on public.contest_seat_assignments (seat_plan_id, lower(btrim(team_title)))
  where team_title is not null;

-- Row-Level Security & least-privilege column grants
alter table public.lab_seat_templates enable row level security;
alter table public.contest_seat_plans enable row level security;
alter table public.contest_seat_assignments enable row level security;

revoke all on public.lab_seat_templates from public;
revoke all on public.contest_seat_plans from public;
revoke all on public.contest_seat_assignments from public;

do $$
declare
  v_role text;
begin
  foreach v_role in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = v_role) then
      execute format('revoke all on public.lab_seat_templates from %I', v_role);
      execute format('revoke all on public.contest_seat_plans from %I', v_role);
      execute format('revoke all on public.contest_seat_assignments from %I', v_role);

      -- Public read of non-sensitive display columns only (created_by excluded)
      execute format(
        'grant select (id, lab_code, lab_name, total_pcs, layout, fixed_pcs, updated_at) on public.lab_seat_templates to %I',
        v_role
      );
      execute format(
        'grant select (id, contest_id, mode, labs, team_collection_id, updated_at) on public.contest_seat_plans to %I',
        v_role
      );
      execute format(
        'grant select (id, seat_plan_id, lab_code, pc_number, mist_id, team_id, team_title, access_role) on public.contest_seat_assignments to %I',
        v_role
      );
    end if;
  end loop;
end $$;

drop policy if exists lab_seat_templates_public_read on public.lab_seat_templates;
create policy lab_seat_templates_public_read
  on public.lab_seat_templates
  for select
  using (true);

drop policy if exists contest_seat_plans_public_read on public.contest_seat_plans;
create policy contest_seat_plans_public_read
  on public.contest_seat_plans
  for select
  using (true);

drop policy if exists contest_seat_assignments_public_read on public.contest_seat_assignments;
create policy contest_seat_assignments_public_read
  on public.contest_seat_assignments
  for select
  using (true);

-- Seed default fixed-PC templates for MMG Lab and IC Lab (5 rows x 8 cols = 40 PCs each).
-- Can be updated later with exact physical lab geometry without changing the schema.
insert into public.lab_seat_templates (lab_code, lab_name, total_pcs, layout, fixed_pcs)
values
  (
    'MMG',
    'MMG Lab',
    40,
    jsonb_build_object(
      'rows', 5,
      'cols', 8,
      'aisle_after_cols', jsonb_build_array(4),
      'orientation', 'front-top',
      'seats', (
        select jsonb_agg(
          jsonb_build_object(
            'pc_number', pc,
            'row', ((pc - 1) / 8) + 1,
            'col', ((pc - 1) % 8) + 1,
            'label', 'PC-' || lpad(pc::text, 2, '0')
          )
          order by pc
        )
        from generate_series(1, 40) as pc
      )
    ),
    (select array_agg(pc order by pc) from generate_series(1, 40) as pc)
  ),
  (
    'IC',
    'IC Lab',
    40,
    jsonb_build_object(
      'rows', 5,
      'cols', 8,
      'aisle_after_cols', jsonb_build_array(4),
      'orientation', 'front-top',
      'seats', (
        select jsonb_agg(
          jsonb_build_object(
            'pc_number', pc,
            'row', ((pc - 1) / 8) + 1,
            'col', ((pc - 1) % 8) + 1,
            'label', 'PC-' || lpad(pc::text, 2, '0')
          )
          order by pc
        )
        from generate_series(1, 40) as pc
      )
    ),
    (select array_agg(pc order by pc) from generate_series(1, 40) as pc)
  )
on conflict (lab_code) do nothing;

commit;

-- Post-apply verification queries:
-- select relname, relrowsecurity from pg_class where relname in ('lab_seat_templates', 'contest_seat_plans', 'contest_seat_assignments');
-- select lab_code, lab_name, total_pcs, cardinality(fixed_pcs) as pc_count from public.lab_seat_templates order by lab_code;
