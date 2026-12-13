-- Apply after the classroom pre-enrollment and global admin forms migrations.
-- Apply before deploying the matching signup and verification code.
begin;

create table if not exists public.signup_handle_reviews (
  user_id uuid primary key references public.users(id) on delete cascade,
  cf_id text not null check (char_length(cf_id) between 1 and 64 and cf_id = btrim(cf_id)),
  vjudge_id text not null check (char_length(vjudge_id) between 1 and 64 and vjudge_id = btrim(vjudge_id))
);

create table if not exists public.verification_email_settings (
  singleton boolean primary key default true check (singleton),
  notification_email text check (char_length(notification_email) between 1 and 254),
  updated_at timestamptz not null default now()
);

create table if not exists public.verification_email_outbox (
  id bigint generated always as identity primary key,
  kinds text[] not null check (
    cardinality(kinds) between 1 and 4
    and kinds <@ array['signup', 'profile_change', 'cf', 'vjudge']::text[]
  ),
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now()
);

create index if not exists verification_email_outbox_due_idx
  on public.verification_email_outbox (next_attempt_at, id);

alter table public.signup_handle_reviews enable row level security;
alter table public.verification_email_settings enable row level security;
alter table public.verification_email_outbox enable row level security;

revoke all on public.signup_handle_reviews, public.verification_email_settings,
  public.verification_email_outbox from public, anon, authenticated;

commit;
