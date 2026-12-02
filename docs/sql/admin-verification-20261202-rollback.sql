-- Resolve combined signup reviews and clear email settings in the updated app.
-- Roll back the application before running this script.
begin;

set local lock_timeout = '5s';
lock table public.signup_handle_reviews, public.verification_email_settings, public.verification_email_outbox in access exclusive mode;

do $$
begin
  if exists (select 1 from public.signup_handle_reviews) then
    raise exception 'Resolve pending signup handle reviews before removing their table';
  end if;
  if exists (select 1 from public.verification_email_outbox)
     or exists (select 1 from public.verification_email_settings where notification_email is not null) then
    raise exception 'Clear verification email settings and pending mail before removing their tables';
  end if;
end;
$$;

drop table public.verification_email_outbox;
drop table public.verification_email_settings;
drop table public.signup_handle_reviews;

commit;
