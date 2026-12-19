-- Run after BOTH migrations:  psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/identity_lock_test.sql
begin;
create temp table _r (name text, ok boolean);
grant all on _r to authenticated, service_role;
create function pg_temp.check(p text, o boolean) returns void language plpgsql as $$ begin insert into _r values (p, coalesce(o,false)); end $$;

insert into auth.users (id,email) values
 ('00000000-0000-0000-0000-0000000000a1','a@x.test'),('00000000-0000-0000-0000-0000000000c1','s1@x.test'),('00000000-0000-0000-0000-0000000000c2','s2@x.test');
set local role service_role;
select public.admin_create_account_records('00000000-0000-0000-0000-0000000000a1','admin','Admin','a@x.test',null,null,false);
select public.admin_create_account_records('00000000-0000-0000-0000-0000000000c1','student','S One','s1@x.test',null,null,true,'R-001');          -- no admission number yet
select public.admin_create_account_records('00000000-0000-0000-0000-0000000000c2','student','S Two','s2@x.test',null,null,true,'R-002','ADM-2'); -- has one
reset role;

-- A) Admin through the API (authenticated role): privilege revoked on both columns
set local role authenticated; set local request.jwt.claim.sub='00000000-0000-0000-0000-0000000000a1';
do $$ begin
  begin update public.students set roll_number='R-777' where roll_number='R-001';
        perform pg_temp.check('admin API cannot update roll_number', false);
  exception when insufficient_privilege then perform pg_temp.check('admin API cannot update roll_number', true); end;
  begin update public.students set admission_number='ADM-9' where roll_number='R-001';
        perform pg_temp.check('admin API cannot update admission_number', false);
  exception when insufficient_privilege then perform pg_temp.check('admin API cannot update admission_number', true); end;
  update public.students set date_of_birth='2015-05-05' where roll_number='R-001';
  perform pg_temp.check('admin can still update other student fields', (select date_of_birth='2015-05-05' from public.students where roll_number='R-001'));
end $$;
reset role;

-- B) Trigger blocks every other path, even the service role / SQL editor
set local role service_role;
do $$ begin
  begin update public.students set roll_number='R-888' where roll_number='R-001';
        perform pg_temp.check('trigger blocks roll_number change (service role)', false);
  exception when check_violation then perform pg_temp.check('trigger blocks roll_number change (service role)', true); end;
  begin update public.students set admission_number='ADM-X' where roll_number='R-002';
        perform pg_temp.check('trigger blocks admission_number change once set', false);
  exception when check_violation then perform pg_temp.check('trigger blocks admission_number change once set', true); end;
  update public.students set admission_number='ADM-1' where roll_number='R-001';
  perform pg_temp.check('admission_number may be set once from NULL (system path)', (select admission_number='ADM-1' from public.students where roll_number='R-001'));
  begin update public.students set admission_number='ADM-1B' where roll_number='R-001';
        perform pg_temp.check('...but not changed again', false);
  exception when check_violation then perform pg_temp.check('...but not changed again', true); end;
  begin update public.students set user_id='00000000-0000-0000-0000-0000000000a1' where roll_number='R-002';
        perform pg_temp.check('trigger blocks re-pointing user_id', false);
  exception when check_violation or unique_violation then perform pg_temp.check('trigger blocks re-pointing user_id', true); end;
  update public.students set roll_number='R-002' where roll_number='R-002';
  perform pg_temp.check('no-op updates of identity fields are allowed', true);
end $$;
reset role;

select case when ok then 'PASS' else 'FAIL' end result, name from _r order by ok, name;
do $$ begin if exists (select 1 from _r where not ok) then raise exception 'IDENTITY LOCK TESTS FAILED'; end if;
  raise notice 'ALL % IDENTITY-LOCK CHECKS PASSED',(select count(*) from _r); end $$;
rollback;
