-- Journekin platform administration is deliberately separate from household roles.
-- Additive migration. No existing family data, grants or policies are changed.
create schema journekin_internal;
revoke all on schema journekin_internal from public, anon, authenticated, service_role;
create table journekin_internal.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'analyst')),
  granted_at timestamptz not null default now()
);
create table journekin_internal.admin_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('overview.read')),
  occurred_at timestamptz not null default now()
);
alter table journekin_internal.platform_admins enable row level security;
alter table journekin_internal.admin_audit enable row level security;
revoke all on all tables in schema journekin_internal from public, anon, authenticated, service_role;
revoke all on all sequences in schema journekin_internal from public, anon, authenticated, service_role;

-- Return totals only, never household identifiers or content. Authenticated users
-- cannot select the role table or audit table, or grant themselves access.
create function public.journekin_admin_overview()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  actor_role text;
  snapshot jsonb;
begin
  if actor is null then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;
  select a.role into actor_role from journekin_internal.platform_admins a
    join auth.users u on u.id = a.user_id
    where a.user_id = actor and u.email_confirmed_at is not null;
  if actor_role is null then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;
  insert into journekin_internal.admin_audit(actor_id, action) values (actor, 'overview.read');
  select jsonb_build_object(
    'generated_at', now(),
    'role', actor_role,
    'registered_accounts', (select count(*) from auth.users),
    'confirmed_accounts', (select count(*) from auth.users where email_confirmed_at is not null),
    'registrations_30d', (select count(*) from auth.users where created_at >= now() - interval '30 days'),
    'signed_in_accounts_30d', (select count(*) from auth.users where last_sign_in_at >= now() - interval '30 days'),
    'atlases', (select count(*) from public.atlases),
    'family_atlases', (select count(*) from public.atlases where type = 'family'),
    'trips', (select count(*) from public.trips),
    'trip_photos', (select count(*) from public.trip_media where media_kind = 'photo'),
    'memories', (select count(*) from public.trip_memories)
  ) into snapshot;
  return snapshot;
end;
$$;
revoke all on function public.journekin_admin_overview() from public, anon, authenticated, service_role;
grant execute on function public.journekin_admin_overview() to authenticated;

-- Fail the migration if direct table access or anonymous execution is exposed.
do $$
begin
  if has_schema_privilege('authenticated','journekin_internal','USAGE')
    or has_schema_privilege('anon','journekin_internal','USAGE')
    or has_table_privilege('authenticated','journekin_internal.platform_admins','SELECT,INSERT,UPDATE,DELETE')
    or has_table_privilege('authenticated','journekin_internal.admin_audit','SELECT,INSERT,UPDATE,DELETE')
    or has_function_privilege('anon','public.journekin_admin_overview()','EXECUTE')
    or not has_function_privilege('authenticated','public.journekin_admin_overview()','EXECUTE') then
    raise exception 'Unsafe Journekin admin privileges';
  end if;
end $$;
