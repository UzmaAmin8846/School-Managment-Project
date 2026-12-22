create table if not exists public.student_transfer_history (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete restrict,
  from_section_id uuid references public.class_sections(id) on delete restrict,
  to_section_id uuid not null references public.class_sections(id) on delete restrict,
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  effective_date date not null,
  reason text,
  batch_id uuid,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.student_shuffle_batches (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  distribution_type text not null,
  effective_date date not null,
  reason text,
  student_count integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint shuffle_distribution_valid check (distribution_type in ('manual', 'equal', 'random'))
);

create index if not exists student_transfer_history_student_idx
  on public.student_transfer_history (student_id, effective_date desc);
create index if not exists student_transfer_history_destination_idx
  on public.student_transfer_history (to_section_id, effective_date desc);
create index if not exists student_shuffle_batch_year_idx
  on public.student_shuffle_batches (academic_year_id, created_at desc);

alter table public.student_transfer_history enable row level security;
alter table public.student_shuffle_batches enable row level security;

do $$ begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'student_transfer_history'
      and policyname = 'student_transfer_history_admin_all'
  ) then
    create policy student_transfer_history_admin_all on public.student_transfer_history
      for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'student_shuffle_batches'
      and policyname = 'student_shuffle_batches_admin_all'
  ) then
    create policy student_shuffle_batches_admin_all on public.student_shuffle_batches
      for all to authenticated using (public.is_admin()) with check (public.is_admin());
  end if;
end $$;

grant select on public.student_transfer_history, public.student_shuffle_batches to authenticated;
grant insert, update, delete on public.student_transfer_history, public.student_shuffle_batches to authenticated;

create or replace function public.transfer_student_section(
  p_student_id uuid,
  p_destination_section_id uuid,
  p_effective_date date,
  p_reason text default null,
  p_batch_id uuid default null
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid;
  v_destination record;
  v_source record;
  v_academic_year_id uuid;
  v_source_count bigint;
  v_destination_count bigint;
  v_history_id uuid;
begin
  v_actor := auth.uid();
  if not public.is_admin() then
    raise exception 'Only admins may transfer students' using errcode = '42501';
  end if;

  select cs.id, cs.class_id, cs.capacity, cs.is_active,
         sc.academic_year_id
  into v_destination
  from public.class_sections cs
  join public.school_classes sc on sc.id = cs.class_id
  where cs.id = p_destination_section_id
  for update;

  if not found or not v_destination.is_active then
    raise exception 'Destination section is missing or inactive' using errcode = 'P0002';
  end if;

  select se.id, se.section_id, se.academic_year_id
  into v_source
  from public.student_section_enrollments se
  where se.student_id = p_student_id and se.status = 'active'
  for update;

  v_academic_year_id := coalesce(v_source.academic_year_id, v_destination.academic_year_id);
  if v_source.section_id is not null
     and v_source.academic_year_id <> v_destination.academic_year_id then
    raise exception 'The destination section belongs to a different academic year';
  end if;
  if v_source.section_id = p_destination_section_id then
    raise exception 'Student is already in the destination section';
  end if;

  select count(*) into v_destination_count
  from public.student_section_enrollments
  where section_id = p_destination_section_id and status = 'active';
  if v_destination_count >= v_destination.capacity then
    raise exception 'Destination section is full';
  end if;

  if v_source.id is not null then
    update public.student_section_enrollments
    set status = 'transferred',
        effective_to = p_effective_date
    where id = v_source.id;
  end if;

  insert into public.student_section_enrollments (
    student_id, section_id, academic_year_id, effective_from, status, created_by
  ) values (
    p_student_id, p_destination_section_id, v_destination.academic_year_id,
    p_effective_date, 'active', v_actor
  );

  insert into public.student_transfer_history (
    student_id, from_section_id, to_section_id, academic_year_id,
    effective_date, reason, batch_id, created_by
  ) values (
    p_student_id, v_source.section_id, p_destination_section_id,
    v_destination.academic_year_id, p_effective_date,
    nullif(trim(coalesce(p_reason, '')), ''), p_batch_id, v_actor
  ) returning id into v_history_id;

  insert into public.audit_logs (
    actor_id, action, entity_type, entity_id, metadata
  ) values (
    v_actor,
    'student.transfer',
    'student',
    p_student_id::text,
    jsonb_build_object(
      'from_section_id', v_source.section_id,
      'to_section_id', p_destination_section_id,
      'effective_date', p_effective_date,
      'reason', p_reason,
      'batch_id', p_batch_id
    )
  );

  return v_history_id;
end $$;

create or replace function public.execute_student_shuffle(
  p_academic_year_id uuid,
  p_distribution_type text,
  p_effective_date date,
  p_reason text,
  p_assignments jsonb
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_batch_id uuid;
  v_assignment jsonb;
  v_student_id uuid;
  v_destination_id uuid;
  v_count integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Only admins may shuffle students' using errcode = '42501';
  end if;
  if p_distribution_type not in ('manual', 'equal', 'random') then
    raise exception 'Invalid distribution type';
  end if;
  if jsonb_typeof(p_assignments) <> 'array' or jsonb_array_length(p_assignments) = 0 then
    raise exception 'At least one student assignment is required';
  end if;

  insert into public.student_shuffle_batches (
    academic_year_id, distribution_type, effective_date, reason,
    student_count, created_by
  ) values (
    p_academic_year_id, p_distribution_type, p_effective_date,
    nullif(trim(coalesce(p_reason, '')), ''), jsonb_array_length(p_assignments),
    auth.uid()
  ) returning id into v_batch_id;

  for v_assignment in select * from jsonb_array_elements(p_assignments)
  loop
    v_student_id := (v_assignment->>'student_id')::uuid;
    v_destination_id := (v_assignment->>'section_id')::uuid;
    perform public.transfer_student_section(
      v_student_id,
      v_destination_id,
      p_effective_date,
      p_reason,
      v_batch_id
    );
    v_count := v_count + 1;
  end loop;

  update public.student_shuffle_batches
  set student_count = v_count
  where id = v_batch_id;

  insert into public.audit_logs (
    actor_id, action, entity_type, entity_id, metadata
  ) values (
    auth.uid(),
    'student.shuffle',
    'shuffle_batch',
    v_batch_id::text,
    jsonb_build_object(
      'distribution_type', p_distribution_type,
      'effective_date', p_effective_date,
      'reason', p_reason,
      'student_count', v_count
    )
  );

  return v_batch_id;
end $$;

revoke execute on function public.transfer_student_section(uuid, uuid, date, text, uuid),
                      public.execute_student_shuffle(uuid, text, date, text, jsonb)
  from public, anon;
grant execute on function public.transfer_student_section(uuid, uuid, date, text, uuid),
                      public.execute_student_shuffle(uuid, text, date, text, jsonb)
  to authenticated;

notify pgrst, 'reload schema';
