-- Module 1 (Admin Dashboard): approved decision -> roll and admission numbers are entered
-- manually by the Admin at admission and CANNOT change afterwards.
-- Additive: does not edit the Phase 1 migration. Rollback: supabase/rollbacks/20260102000000_*.down.sql

-- 1) Privilege level: Admins can no longer update these columns through the API.
revoke update (roll_number, admission_number) on public.students from authenticated;

-- 2) Data level (defence in depth, applies to EVERY role incl. service_role and SQL editor):
--    * roll_number: never changes
--    * admission_number: may be set once if it was NULL, never changed afterwards
--    * user_id: a student record can never be re-pointed at another account
create function public.students_lock_identity() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.roll_number is distinct from old.roll_number then
    raise exception 'roll_number cannot be changed after admission' using errcode = '23514';
  end if;
  if old.admission_number is not null and new.admission_number is distinct from old.admission_number then
    raise exception 'admission_number cannot be changed after admission' using errcode = '23514';
  end if;
  if new.user_id is distinct from old.user_id then
    raise exception 'user_id cannot be changed' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger students_lock_identity
before update on public.students
for each row execute function public.students_lock_identity();

revoke execute on function public.students_lock_identity() from public, anon, authenticated;
