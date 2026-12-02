-- Apply after admin-verification-20261202.sql.
-- Verified handles remain on users until a replacement is approved.
begin;

set local lock_timeout = '5s';

create table if not exists public.judge_handle_change_requests (
  user_id uuid not null references public.users(id) on delete cascade,
  provider text not null check (provider in ('cf', 'vjudge')),
  handle text not null check (char_length(handle) between 1 and 64 and handle = btrim(handle)),
  submitted_at timestamptz not null default now(),
  primary key (user_id, provider)
);

alter table public.judge_handle_change_requests enable row level security;
revoke all on public.judge_handle_change_requests from public, anon, authenticated;

commit;
