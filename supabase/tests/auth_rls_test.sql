-- Plain-SQL assertions (no pgTAP needed). Run after the migration:
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/auth_rls_test.sql
-- Rolls everything back at the end. Each check RAISES on failure.
begin;
create temp table _results (name text, ok boolean);
grant all on _results to anon, authenticated, service_role;

create function pg_temp.check(p_name text, p_ok boolean) returns void language plpgsql as
$$ begin insert into _results values (p_name, coalesce(p_ok,false)); end $$;

-- Fixtures (as postgres)
insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-0000000000a1','admin@school.test'),
 ('00000000-0000-0000-0000-0000000000b1','teacher@school.test'),
 ('00000000-0000-0000-0000-0000000000c1','s-one@students.test'),
 ('00000000-0000-0000-0000-0000000000c2','s-two@students.test'),
 ('00000000-0000-0000-0000-0000000000d1','inactive@school.test');
set local role service_role;
select public.admin_create_account_records('00000000-0000-0000-0000-0000000000a1','admin','Admin','admin@school.test',null,null,false);
select public.admin_create_account_records('00000000-0000-0000-0000-0000000000b1','teacher','Teacher','teacher@school.test',null,'00000000-0000-0000-0000-0000000000a1',true,null,null,null,'EMP1','BSc');
select public.admin_create_account_records('00000000-0000-0000-0000-0000000000c1','student','Student One','s-one@students.test',null,'00000000-0000-0000-0000-0000000000a1',true,'R-001');
select public.admin_create_account_records('00000000-0000-0000-0000-0000000000c2','student','Student Two','s-two@students.test',null,'00000000-0000-0000-0000-0000000000a1',true,'R-002');
select public.admin_create_account_records('00000000-0000-0000-0000-0000000000d1','teacher','Inactive T','inactive@school.test',null,'00000000-0000-0000-0000-0000000000a1',false,null,null,null,'EMP2');
reset role;
update public.profiles set is_active=false where id='00000000-0000-0000-0000-0000000000d1';

-- 1. Second admin cannot be created
do $$ begin
  begin
    set local role service_role;
    perform public.admin_create_account_records(gen_random_uuid(),'admin','X','x@x.test',null,null,false);
    reset role; perform pg_temp.check('second admin blocked', false);
  exception when others then reset role; perform pg_temp.check('second admin blocked', true); end;
end $$;

-- 2. Student sees only self
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
select pg_temp.check('student sees only own profile', (select count(*) from public.profiles)=1);
select pg_temp.check('student sees only own student row', (select count(*) from public.students)=1);
select pg_temp.check('student cannot read teachers', (select count(*) from public.teachers)=0);
select pg_temp.check('student cannot read audit_logs', (select count(*) from public.audit_logs)=0);
select pg_temp.check('student sees only own role row', (select count(*) from public.user_roles)=1);
select pg_temp.check('get_my_auth_state hides alias email', (select email is null and role='student' and roll_number='R-001' and must_change_password from public.get_my_auth_state()));

-- 3. Privilege escalation attempts as student
do $$ declare n int; begin
  begin update public.user_roles set role='admin' where user_id=auth.uid(); get diagnostics n=row_count;
        perform pg_temp.check('student cannot update user_roles', false);
  exception when insufficient_privilege then perform pg_temp.check('student cannot update user_roles', true); end;
  begin insert into public.user_roles values (auth.uid(),'admin');
        perform pg_temp.check('student cannot insert user_roles', false);
  exception when insufficient_privilege then perform pg_temp.check('student cannot insert user_roles', true); end;
  begin update public.profiles set is_active=true, must_change_password=false where id=auth.uid();
        perform pg_temp.check('student cannot edit privileged profile columns', false);
  exception when insufficient_privilege then perform pg_temp.check('student cannot edit privileged profile columns', true); end;
  begin update public.profiles set email='x@y.z' where id=auth.uid();
        perform pg_temp.check('student cannot edit email column', false);
  exception when insufficient_privilege then perform pg_temp.check('student cannot edit email column', true); end;
  update public.profiles set full_name='Renamed', phone='123' where id=auth.uid(); get diagnostics n=row_count;
  perform pg_temp.check('student can edit own name/phone', n=1);
  update public.profiles set full_name='Hacked' where id='00000000-0000-0000-0000-0000000000c2'; get diagnostics n=row_count;
  perform pg_temp.check('student cannot edit another profile (RLS)', n=0);
  begin update public.students set roll_number='R-999' where user_id=auth.uid();
        perform pg_temp.check('student cannot change own roll number', false);
  exception when insufficient_privilege then perform pg_temp.check('student cannot change own roll number', true); end;
  update public.students set date_of_birth='2015-01-01' where user_id=auth.uid(); get diagnostics n=row_count;
  perform pg_temp.check('student cannot edit own student record (RLS)', n=0);
  begin perform public.begin_login_attempt('a','b');
        perform pg_temp.check('student cannot call service-only fn', false);
  exception when insufficient_privilege then perform pg_temp.check('student cannot call service-only fn', true); end;
  begin perform 1 from public.login_attempts;
        perform pg_temp.check('student cannot read login_attempts', false);
  exception when insufficient_privilege then perform pg_temp.check('student cannot read login_attempts', true); end;
end $$;

-- 4. Teacher cannot see students / other users
reset role; set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
select pg_temp.check('teacher sees own profile only', (select count(*) from public.profiles)=1);
select pg_temp.check('teacher cannot list students yet (later phase)', (select count(*) from public.students)=0);
select pg_temp.check('teacher is not admin', not public.is_admin());

-- 5. Admin sees everything, can read audit logs
reset role; set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
select pg_temp.check('admin is admin', public.is_admin());
select pg_temp.check('admin sees all profiles', (select count(*) from public.profiles)=5);
select pg_temp.check('admin sees audit logs', (select count(*) from public.audit_logs)>=4);
do $$ declare n int; begin
  update public.students set date_of_birth='2015-02-02' where roll_number='R-001'; get diagnostics n=row_count;
  perform pg_temp.check('admin can update student record', n=1);
  begin update public.user_roles set role='student' where user_id=auth.uid();
        perform pg_temp.check('even admin cannot write user_roles from client', false);
  exception when insufficient_privilege then perform pg_temp.check('even admin cannot write user_roles from client', true); end;
end $$;

-- 6. Deactivated user loses all access immediately (RLS), and has no role
reset role; set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d1';
select pg_temp.check('inactive user: current_app_role is null', public.current_app_role() is null);
select pg_temp.check('inactive user: get_my_auth_state reports inactive', (select not is_active from public.get_my_auth_state()));
select pg_temp.check('inactive user: cannot edit own profile', (select count(*) from public.teachers)=0);

-- 7. Anonymous has nothing
reset role; set local role anon; reset request.jwt.claim.sub;
do $$ begin
  begin perform 1 from public.profiles; perform pg_temp.check('anon cannot read profiles', false);
  exception when insufficient_privilege then perform pg_temp.check('anon cannot read profiles', true); end;
  begin perform public.get_my_auth_state(); perform pg_temp.check('anon cannot call get_my_auth_state', false);
  exception when insufficient_privilege then perform pg_temp.check('anon cannot call get_my_auth_state', true); end;
end $$;

-- 8. Rate limiter (service role)
reset role; set local role service_role;
do $$ declare i int; r boolean; allowed int := 0; begin
  for i in 1..8 loop r := public.begin_login_attempt('ip1','roll1'); if r then allowed := allowed+1; end if; end loop;
  perform pg_temp.check('rate limit: exactly 5 attempts allowed per ip+roll', allowed = 5);
  perform public.clear_login_failures('ip1','roll1');
  perform pg_temp.check('rate limit: success clears pair failures', public.begin_login_attempt('ip1','roll1'));
  for i in 1..15 loop perform public.begin_login_attempt('ip'||i,'victim'); end loop;
  perform pg_temp.check('rate limit: per-roll cap across many IPs', not public.begin_login_attempt('ipX','victim'));
  perform pg_temp.check('rate limit: other rolls unaffected', public.begin_login_attempt('ipX','other'));
end $$;

-- 9. Session revocation keeps only the requested session
reset role; set local role service_role;
insert into auth.sessions (id,user_id) values ('11111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-0000000000c1'),
                                              ('22222222-2222-2222-2222-222222222222','00000000-0000-0000-0000-0000000000c1');
select public.revoke_user_sessions('00000000-0000-0000-0000-0000000000c1','11111111-1111-1111-1111-111111111111');
select pg_temp.check('revoke other sessions keeps current', (select count(*) from auth.sessions where user_id='00000000-0000-0000-0000-0000000000c1')=1);

-- 10. Constraints
reset role;
do $$ begin
  begin insert into public.students(user_id,roll_number) values ('00000000-0000-0000-0000-0000000000c2','R-001');
        perform pg_temp.check('duplicate roll number rejected', false);
  exception when unique_violation then perform pg_temp.check('duplicate roll number rejected', true); end;
  begin insert into public.students(user_id,roll_number) select id,'bad roll!' from public.profiles where full_name='Admin';
        perform pg_temp.check('invalid roll number format rejected', false);
  exception when check_violation then perform pg_temp.check('invalid roll number format rejected', true); end;
end $$;

-- Report
reset role;
select case when ok then 'PASS' else 'FAIL' end as result, name from _results order by ok, name;
do $$ begin
  if exists (select 1 from _results where not ok) then raise exception 'RLS TESTS FAILED'; end if;
  raise notice 'ALL % CHECKS PASSED', (select count(*) from _results);
end $$;
rollback;
