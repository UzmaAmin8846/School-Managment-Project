create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null,
  short_name text,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subject_name_valid check (char_length(trim(name)) between 1 and 100),
  constraint subject_code_valid check (char_length(trim(code)) between 1 and 30)
);

create unique index if not exists subjects_code_unique
  on public.subjects (lower(code));

create table if not exists public.subject_teacher_assignments (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  teacher_id uuid not null references public.teachers(id) on delete restrict,
  class_id uuid not null references public.school_classes(id) on delete restrict,
  section_id uuid references public.class_sections(id) on delete restrict,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists subject_teacher_class_active_unique
  on public.subject_teacher_assignments (
    academic_year_id, subject_id, teacher_id, class_id
  ) where section_id is null and is_active;

create unique index if not exists subject_teacher_section_active_unique
  on public.subject_teacher_assignments (
    academic_year_id, subject_id, teacher_id, section_id
  ) where section_id is not null and is_active;

create index if not exists subjects_active_name_idx
  on public.subjects (is_active, lower(name));
create index if not exists subject_assignment_year_idx
  on public.subject_teacher_assignments (academic_year_id, is_active);
create index if not exists subject_assignment_teacher_idx
  on public.subject_teacher_assignments (teacher_id, is_active);
create index if not exists subject_assignment_class_idx
  on public.subject_teacher_assignments (class_id, is_active);
create index if not exists subject_assignment_section_idx
  on public.subject_teacher_assignments (section_id, is_active);

alter table public.subjects enable row level security;
alter table public.subject_teacher_assignments enable row level security;

do $$ begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'subjects'
      and policyname = 'subjects_admin_all'
  ) then
    create policy subjects_admin_all on public.subjects
      for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'subject_teacher_assignments'
      and policyname = 'subject_assignments_admin_all'
  ) then
    create policy subject_assignments_admin_all on public.subject_teacher_assignments
      for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
end $$;

create or replace function public.validate_subject_assignment()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_year_id uuid;
  v_section_class_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Only admins may manage subject assignments' using errcode = '42501';
  end if;

  select sc.academic_year_id
  into v_year_id
  from public.school_classes sc
  where sc.id = new.class_id;

  if not found or v_year_id <> new.academic_year_id then
    raise exception 'Class does not belong to the selected academic year';
  end if;

  if new.section_id is not null then
    select cs.class_id
    into v_section_class_id
    from public.class_sections cs
    where cs.id = new.section_id;
    if not found or v_section_class_id <> new.class_id then
      raise exception 'Section does not belong to the selected class';
    end if;
  end if;

  return new;
end $$;

drop trigger if exists subject_assignment_validate on public.subject_teacher_assignments;
create trigger subject_assignment_validate
before insert or update on public.subject_teacher_assignments
for each row execute function public.validate_subject_assignment();

create or replace function public.delete_subject(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins may manage subjects' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.subject_teacher_assignments
    where subject_id = p_id
  ) then
    raise exception 'Subject has assignments and cannot be deleted' using errcode = '23503';
  end if;
  delete from public.subjects where id = p_id;
end $$;

create or replace function public.delete_subject_assignment(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins may manage subject assignments' using errcode = '42501';
  end if;
  delete from public.subject_teacher_assignments where id = p_id;
end $$;

create or replace function public.log_subject_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_action text;
  v_id text;
begin
  v_action := case tg_op
    when 'INSERT' then 'subject.create'
    when 'UPDATE' then 'subject.update'
    when 'DELETE' then 'subject.delete'
  end;
  v_id := coalesce((case when tg_op = 'DELETE' then to_jsonb(old)->>'id' else to_jsonb(new)->>'id' end), '');
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    v_action,
    tg_table_name,
    v_id,
    jsonb_build_object(
      'operation', tg_op,
      'old', case when tg_op = 'DELETE' then to_jsonb(old) else null end,
      'new', case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end
    )
  );
  return coalesce(new, old);
end $$;

drop trigger if exists subjects_audit on public.subjects;
create trigger subjects_audit after insert or update or delete on public.subjects
  for each row execute function public.log_subject_change();

drop trigger if exists subject_assignments_audit on public.subject_teacher_assignments;
create trigger subject_assignments_audit after insert or update or delete on public.subject_teacher_assignments
  for each row execute function public.log_subject_change();

grant select on public.subjects, public.subject_teacher_assignments to authenticated;
grant insert, update, delete on public.subjects, public.subject_teacher_assignments to authenticated;

revoke execute on function public.delete_subject(uuid),
                      public.delete_subject_assignment(uuid)
  from public, anon;
grant execute on function public.delete_subject(uuid),
                      public.delete_subject_assignment(uuid)
  to authenticated;

notify pgrst, 'reload schema';
