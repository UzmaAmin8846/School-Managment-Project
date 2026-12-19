-- =====================================================================
-- Authentication foundation: roles, profiles, students, teachers,
-- audit log, login rate limiting, RLS, and service-only helper functions.
-- Single-school system. Exactly three roles: admin, teacher, student.
-- There is NO parent role: parents use the student's credentials.
-- =====================================================================

create type public.app_role as enum ('admin', 'teacher', 'student');

-- ---------- Tables ----------------------------------------------------
create table public.profiles (
  id                   uuid primary key references auth.users (id) on delete cascade,
  full_name            text not null check (char_length(full_name) between 1 and 120),
  email                text,                       -- for students: internal login alias, never shown
  phone                text check (phone is null or char_length(phone) <= 30),
  avatar_url           text,
  is_active            boolean not null default true,
  must_change_password boolean not null default true,
  created_by           uuid references auth.users (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create unique index profiles_email_lower_key on public.profiles (lower(email)) where email is not null;

-- One role per user. NEVER derive roles from user_metadata (user-editable).
create table public.user_roles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  role    public.app_role not null
);
create index user_roles_role_idx on public.user_roles (role);

create table public.students (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null unique references public.profiles (id) on delete cascade,
  roll_number      text not null unique
                   check (roll_number ~ '^[A-Z0-9][A-Z0-9/-]{0,29}$'),   -- stored upper-case
  admission_number text unique,
  date_of_birth    date,
  created_at       timestamptz not null default now()
);

create table public.teachers (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null unique references public.profiles (id) on delete cascade,
  employee_number text not null unique,
  qualification   text,
  created_at      timestamptz not null default now()
);

create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid references auth.users (id) on delete set null,
  action      text not null,
  entity_type text not null,
  entity_id   text,
  metadata    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

-- Rate limiting for Roll Number login. Only hashes are stored (HMAC with a server pepper).
create table public.login_attempts (
  id         bigint generated always as identity primary key,
  ip_hash    text not null,
  id_hash    text not null,
  created_at timestamptz not null default now()
);
create index login_attempts_pair_idx on public.login_attempts (ip_hash, id_hash, created_at);
create index login_attempts_ip_idx   on public.login_attempts (ip_hash, created_at);
create index login_attempts_id_idx   on public.login_attempts (id_hash, created_at);
create index login_attempts_time_idx on public.login_attempts (created_at);

-- ---------- updated_at trigger ---------------------------------------
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

-- ---------- Authorization helpers (SECURITY DEFINER, pinned search_path) ----
create function public.current_app_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select ur.role
  from public.user_roles ur
  join public.profiles p on p.id = ur.user_id
  where ur.user_id = (select auth.uid()) and p.is_active
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_app_role() = 'admin', false)
$$;

-- What the client uses to verify role / active flag / forced password change.
create function public.get_my_auth_state()
returns table (user_id uuid, role public.app_role, full_name text, email text,
               is_active boolean, must_change_password boolean, roll_number text)
language sql stable security definer set search_path = '' as $$
  select p.id, ur.role, p.full_name,
         case when ur.role = 'student' then null else p.email end,
         p.is_active, p.must_change_password, s.roll_number
  from public.profiles p
  join public.user_roles ur on ur.user_id = p.id
  left join public.students s on s.user_id = p.id
  where p.id = (select auth.uid())
$$;

-- ---------- Row Level Security -------------------------------------
alter table public.profiles       enable row level security;
alter table public.user_roles     enable row level security;
alter table public.students       enable row level security;
alter table public.teachers       enable row level security;
alter table public.audit_logs     enable row level security;
alter table public.login_attempts enable row level security;

-- Start from zero privileges, then grant the minimum.
revoke all on public.profiles, public.user_roles, public.students, public.teachers,
              public.audit_logs, public.login_attempts from anon, authenticated;

grant select on public.profiles, public.user_roles, public.students,
                public.teachers, public.audit_logs to authenticated;
-- Column-level grants: users can never touch role, is_active, must_change_password, email.
grant update (full_name, phone, avatar_url) on public.profiles to authenticated;
grant update (roll_number, admission_number, date_of_birth) on public.students to authenticated;
grant update (employee_number, qualification) on public.teachers to authenticated;
-- No INSERT / DELETE grants and no write access to user_roles for clients:
-- accounts are created only by Edge Functions using the service role.

create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());
create policy profiles_update on public.profiles for update to authenticated
  using ((id = (select auth.uid()) and is_active) or public.is_admin())
  with check ((id = (select auth.uid()) and is_active) or public.is_admin());

create policy user_roles_select on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create policy students_select on public.students for select to authenticated
  using ((user_id = (select auth.uid()) and public.current_app_role() = 'student') or public.is_admin());
create policy students_admin_update on public.students for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy teachers_select on public.teachers for select to authenticated
  using ((user_id = (select auth.uid()) and public.current_app_role() = 'teacher') or public.is_admin());
create policy teachers_admin_update on public.teachers for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy audit_logs_admin_select on public.audit_logs for select to authenticated
  using (public.is_admin());
-- login_attempts: RLS on, no policies, no grants => unreachable from the API.

-- ---------- Service-role-only functions ----------------------------------
create function public.begin_login_attempt(
  p_ip_hash text, p_id_hash text,
  p_window interval default interval '15 minutes',
  p_max_pair int default 5, p_max_ip int default 30, p_max_id int default 15)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_since timestamptz := now() - p_window; v_pair int; v_ip int; v_id int;
begin
  delete from public.login_attempts where created_at < now() - interval '1 day';
  insert into public.login_attempts (ip_hash, id_hash) values (p_ip_hash, p_id_hash);
  select count(*) into v_pair from public.login_attempts
    where ip_hash = p_ip_hash and id_hash = p_id_hash and created_at >= v_since;
  select count(*) into v_ip from public.login_attempts
    where ip_hash = p_ip_hash and created_at >= v_since;
  select count(*) into v_id from public.login_attempts
    where id_hash = p_id_hash and created_at >= v_since;
  return v_pair <= p_max_pair and v_ip <= p_max_ip and v_id <= p_max_id;
end $$;

create function public.clear_login_failures(p_ip_hash text, p_id_hash text)
returns void language sql security definer set search_path = '' as $$
  delete from public.login_attempts where ip_hash = p_ip_hash and id_hash = p_id_hash
$$;

create function public.write_audit_log(p_actor uuid, p_action text, p_entity_type text,
                                       p_entity_id text, p_metadata jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (p_actor, p_action, p_entity_type, p_entity_id, coalesce(p_metadata, '{}'))
$$;

create function public.revoke_user_sessions(p_user_id uuid, p_keep_session uuid default null)
returns void language sql security definer set search_path = '' as $$
  delete from auth.sessions
  where user_id = p_user_id and (p_keep_session is null or id <> p_keep_session)
$$;

-- Creates profile + role + role-specific row atomically (one transaction).
create function public.admin_create_account_records(
  p_user_id uuid, p_role public.app_role, p_full_name text, p_email text, p_phone text,
  p_created_by uuid, p_must_change boolean,
  p_roll_number text default null, p_admission_number text default null, p_date_of_birth date default null,
  p_employee_number text default null, p_qualification text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_role = 'admin' then
    perform pg_advisory_xact_lock(hashtext('bootstrap_first_admin'));
    if exists (select 1 from public.user_roles where role = 'admin') then
      raise exception 'An admin already exists' using errcode = 'P0001';
    end if;
  end if;

  insert into public.profiles (id, full_name, email, phone, must_change_password, created_by)
  values (p_user_id, p_full_name, p_email, p_phone, p_must_change, p_created_by);
  insert into public.user_roles (user_id, role) values (p_user_id, p_role);

  if p_role = 'student' then
    insert into public.students (user_id, roll_number, admission_number, date_of_birth)
    values (p_user_id, p_roll_number, p_admission_number, p_date_of_birth);
  elsif p_role = 'teacher' then
    insert into public.teachers (user_id, employee_number, qualification)
    values (p_user_id, p_employee_number, p_qualification);
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (p_created_by, 'account.create', 'profile', p_user_id::text, jsonb_build_object('role', p_role));
end $$;

-- ---------- Function privileges ------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;
grant  execute on function public.current_app_role(), public.is_admin(), public.get_my_auth_state()
  to authenticated;
grant  execute on function public.begin_login_attempt(text, text, interval, int, int, int),
  public.clear_login_failures(text, text),
  public.write_audit_log(uuid, text, text, text, jsonb),
  public.revoke_user_sessions(uuid, uuid),
  public.admin_create_account_records(uuid, public.app_role, text, text, text, uuid, boolean,
                                      text, text, date, text, text)
  to service_role;
