-- Manual rollback (the Supabase CLI does not run down-migrations automatically):
--   psql "$DB_URL" -f supabase/rollbacks/20260102000000_lock_student_identity_numbers.down.sql
-- Then remove the version from the migration history:
--   supabase migration repair --status reverted 20260102000000
drop trigger if exists students_lock_identity on public.students;
drop function if exists public.students_lock_identity();
grant update (roll_number, admission_number) on public.students to authenticated;
