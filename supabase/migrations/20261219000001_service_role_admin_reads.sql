-- Edge Functions use the service role to verify the caller's active profile and role.
grant usage on schema public to service_role;
grant select on table public.profiles to service_role;
grant select on table public.user_roles to service_role;
