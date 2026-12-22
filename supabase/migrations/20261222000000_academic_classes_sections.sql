create table if not exists public.academic_years (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  start_date date not null,
  end_date date not null,
  is_current boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint academic_year_name_unique unique (name),
  constraint academic_year_date_valid check (end_date >= start_date)
);

create table if not exists public.school_classes (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  name text not null,
  grade_level integer,
  display_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint school_class_name_unique unique (academic_year_id, name),
  constraint school_class_grade_valid check (grade_level is null or grade_level between 1 and 20),
  constraint school_class_order_valid check (display_order >= 0)
);

create table if not exists public.class_sections (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.school_classes(id) on delete restrict,
  name text not null,
  capacity integer not null default 40,
  class_teacher_id uuid references public.teachers(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint class_section_name_unique unique (class_id, name),
  constraint class_section_capacity_valid check (capacity between 1 and 500)
);

create table if not exists public.student_section_enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete restrict,
  section_id uuid not null references public.class_sections(id) on delete restrict,
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  effective_from date not null,
  effective_to date,
  status text not null default 'active',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint enrollment_status_valid check (status in ('active', 'completed', 'transferred')),
  constraint enrollment_date_valid check (effective_to is null or effective_to >= effective_from)
);

create unique index if not exists student_one_active_enrollment_idx
  on public.student_section_enrollments (student_id)
  where status = 'active';

create index if not exists academic_year_current_idx on public.academic_years (is_current) where is_current;
create index if not exists school_class_year_idx on public.school_classes (academic_year_id, display_order);
create index if not exists class_section_class_idx on public.class_sections (class_id, name);
create index if not exists student_enrollment_section_idx on public.student_section_enrollments (section_id, status);

alter table public.academic_years enable row level security;
alter table public.school_classes enable row level security;
alter table public.class_sections enable row level security;
alter table public.student_section_enrollments enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'academic_years' and policyname = 'academic_years_admin_all') then
    create policy academic_years_admin_all on public.academic_years
      for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'school_classes' and policyname = 'school_classes_admin_all') then
    create policy school_classes_admin_all on public.school_classes
      for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'class_sections' and policyname = 'class_sections_admin_all') then
    create policy class_sections_admin_all on public.class_sections
      for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'student_section_enrollments' and policyname = 'student_enrollments_admin_all') then
    create policy student_enrollments_admin_all on public.student_section_enrollments
      for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
end $$;

create or replace function public.set_academic_year_current(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Only admins may manage academic years' using errcode = '42501'; end if;
  update public.academic_years set is_current = false, updated_at = now();
  update public.academic_years set is_current = true, is_active = true, updated_at = now() where id = p_id;
  if not found then raise exception 'Academic year not found' using errcode = 'P0002'; end if;
end $$;

create or replace function public.section_student_count(p_section_id uuid)
returns bigint language sql stable security definer set search_path = ''
as $$
  select count(*) from public.student_section_enrollments
  where section_id = p_section_id and status = 'active';
$$;

create or replace function public.delete_academic_year(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Only admins may manage academic years' using errcode = '42501'; end if;
  if exists (select 1 from public.school_classes where academic_year_id = p_id) then
    raise exception 'Academic year has classes and cannot be deleted' using errcode = '23503';
  end if;
  delete from public.academic_years where id = p_id;
end $$;

create or replace function public.delete_school_class(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Only admins may manage classes' using errcode = '42501'; end if;
  if exists (select 1 from public.class_sections where class_id = p_id) then
    raise exception 'Class has sections and cannot be deleted' using errcode = '23503';
  end if;
  delete from public.school_classes where id = p_id;
end $$;

create or replace function public.delete_class_section(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Only admins may manage sections' using errcode = '42501'; end if;
  if exists (select 1 from public.student_section_enrollments where section_id = p_id) then
    raise exception 'Section has enrollment history and cannot be deleted' using errcode = '23503';
  end if;
  delete from public.class_sections where id = p_id;
end $$;

revoke execute on all functions in schema public from public, anon;
grant select on public.academic_years, public.school_classes, public.class_sections,
               public.student_section_enrollments to authenticated;
grant insert, update, delete on public.academic_years, public.school_classes,
                               public.class_sections, public.student_section_enrollments
  to authenticated;
grant execute on function public.set_academic_year_current(uuid),
                      public.section_student_count(uuid),
                      public.delete_academic_year(uuid),
                      public.delete_school_class(uuid),
                      public.delete_class_section(uuid)
  to authenticated;

create or replace function public.log_academic_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_action text;
  v_id text;
  v_metadata jsonb;
begin
  v_action := case tg_op
    when 'INSERT' then 'academic.create'
    when 'UPDATE' then 'academic.update'
    when 'DELETE' then 'academic.delete'
  end;
  v_id := coalesce((case when tg_op = 'DELETE' then to_jsonb(old)->>'id' else to_jsonb(new)->>'id' end), '');
  v_metadata := jsonb_build_object(
    'table', tg_table_name,
    'operation', tg_op,
    'old', case when tg_op = 'DELETE' then to_jsonb(old) else null end,
    'new', case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end
  );
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values ((select auth.uid()), v_action, tg_table_name, v_id, v_metadata);
  return coalesce(new, old);
end $$;

drop trigger if exists academic_year_audit on public.academic_years;
create trigger academic_year_audit after insert or update or delete on public.academic_years
  for each row execute function public.log_academic_change();
drop trigger if exists school_class_audit on public.school_classes;
create trigger school_class_audit after insert or update or delete on public.school_classes
  for each row execute function public.log_academic_change();
drop trigger if exists class_section_audit on public.class_sections;
create trigger class_section_audit after insert or update or delete on public.class_sections
  for each row execute function public.log_academic_change();

notify pgrst, 'reload schema';
