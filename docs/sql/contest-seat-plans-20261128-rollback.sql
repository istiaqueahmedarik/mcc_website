begin;

-- Destructive rollback for docs/sql/contest-seat-plans-20261128.sql.
-- Back up seat plan tables before executing if production seat plans exist.

drop table if exists public.contest_seat_assignments;
drop table if exists public.contest_seat_plans;
drop table if exists public.lab_seat_templates;

commit;
