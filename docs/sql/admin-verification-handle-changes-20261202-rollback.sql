-- Roll back the app first. Keep outstanding replacements for review.
begin;

set local lock_timeout = '5s';
lock table public.judge_handle_change_requests in access exclusive mode;
do $$
begin
  if exists (select 1 from public.judge_handle_change_requests) then
    raise exception 'Resolve pending handle replacements before removing their table';
  end if;
end;
$$;

drop table public.judge_handle_change_requests;

commit;
