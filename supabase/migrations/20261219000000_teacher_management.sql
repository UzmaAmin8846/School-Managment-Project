-- Teacher Management module support.

create index if not exists profiles_full_name_lower_idx
  on public.profiles ((lower(full_name)));
create index if not exists profiles_email_lower_idx
  on public.profiles ((lower(email))) where email is not null;
create index if not exists profiles_active_lookup_idx
  on public.profiles (is_active, must_change_password);
create index if not exists teachers_employee_lower_idx
  on public.teachers ((lower(employee_number)));

create or replace function public.list_teachers(
  p_search text default '',
  p_active text default 'all',
  p_pending text default 'all',
  p_qualification text default '',
  p_page int default 1,
  p_page_size int default 25,
  p_sort_key text default 'full_name',
  p_sort_dir text default 'asc'
)
returns table (
  user_id uuid,
  teacher_id uuid,
  full_name text,
  email text,
  phone text,
  employee_number text,
  qualification text,
  is_active boolean,
  must_change_password boolean,
  created_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_search text := trim(coalesce(p_search, ''));
  v_qualification text := trim(coalesce(p_qualification, ''));
  v_page int := greatest(coalesce(p_page, 1), 1);
  v_page_size int := least(greatest(coalesce(p_page_size, 25), 1), 100);
  v_offset int;
begin
  if not public.is_admin() then
    raise exception 'Only admins may list teachers' using errcode = '42501';
  end if;

  v_offset := (v_page - 1) * v_page_size;

  return query
  with filtered as (
    select
      p.id as user_id,
      t.id as teacher_id,
      p.full_name,
      p.email,
      p.phone,
      t.employee_number,
      t.qualification,
      p.is_active,
      p.must_change_password,
      p.created_at
    from public.profiles p
    join public.user_roles ur on ur.user_id = p.id
    join public.teachers t on t.user_id = p.id
    where ur.role = 'teacher'
      and (v_search = '' or
        p.full_name ilike '%' || v_search || '%' or
        coalesce(p.email, '') ilike '%' || v_search || '%' or
        coalesce(p.phone, '') ilike '%' || v_search || '%' or
        t.employee_number ilike '%' || v_search || '%' or
        coalesce(t.qualification, '') ilike '%' || v_search || '%')
      and (p_active = 'all' or
        (p_active = 'active' and p.is_active) or
        (p_active = 'inactive' and not p.is_active))
      and (p_pending = 'all' or
        (p_pending = 'pending' and p.must_change_password) or
        (p_pending = 'complete' and not p.must_change_password))
      and (v_qualification = '' or
        coalesce(t.qualification, '') ilike '%' || v_qualification || '%')
  ), counted as (
    select filtered.*, count(*) over () as total_count
    from filtered
  )
  select
    counted.user_id,
    counted.teacher_id,
    counted.full_name,
    counted.email,
    counted.phone,
    counted.employee_number,
    counted.qualification,
    counted.is_active,
    counted.must_change_password,
    counted.created_at,
    counted.total_count
  from counted
  order by
    case when p_sort_key = 'employee_number' and p_sort_dir = 'desc' then counted.employee_number end desc nulls last,
    case when p_sort_key = 'employee_number' and p_sort_dir <> 'desc' then counted.employee_number end asc nulls last,
    case when p_sort_key = 'full_name' and p_sort_dir = 'desc' then counted.full_name end desc nulls last,
    case when p_sort_key = 'full_name' and p_sort_dir <> 'desc' then counted.full_name end asc nulls last,
    case when p_sort_key = 'created_at' and p_sort_dir = 'desc' then counted.created_at end desc nulls last,
    case when p_sort_key = 'created_at' and p_sort_dir <> 'desc' then counted.created_at end asc nulls last,
    counted.full_name asc
  limit v_page_size offset v_offset;
end $$;

revoke execute on function public.list_teachers(text, text, text, text, int, int, text, text) from public, anon;
grant execute on function public.list_teachers(text, text, text, text, int, int, text, text) to authenticated;
