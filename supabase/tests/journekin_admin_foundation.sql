-- Run as database maintainer after migration and owner bootstrap.
-- All test requests and audit entries are rolled back; no family data is written.
begin;

do $$
begin
  if (select count(*) from journekin_internal.platform_admins) < 1 then
    raise exception 'An authorised platform administrator must be provisioned first';
  end if;
  perform set_config('request.jwt.claim.sub', coalesce(
    (select u.id::text from auth.users u
     where not exists (select 1 from journekin_internal.platform_admins a where a.user_id=u.id)
     limit 1), '00000000-0000-4000-8000-000000000001'), true);
end $$;
set local role authenticated;
do $$
begin
  begin
    perform public.journekin_admin_overview();
    raise exception 'FAIL: non-admin could read platform overview';
  exception when insufficient_privilege then null;
  end;
  begin
    perform count(*) from journekin_internal.platform_admins;
    raise exception 'FAIL: non-admin could read role registry';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set local role anon;
do $$
begin
  begin
    perform public.journekin_admin_overview();
    raise exception 'FAIL: anonymous user could execute platform overview';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

do $$
begin
  perform set_config('request.jwt.claim.sub', (select user_id::text from journekin_internal.platform_admins where role='owner' limit 1), true);
end $$;
set local role authenticated;
do $$
declare s jsonb;
begin
  s := public.journekin_admin_overview();
  if s->>'role' <> 'owner' or not (s ? 'registered_accounts' and s ? 'trips' and s ? 'trip_photos')
    or jsonb_typeof(s->'registered_accounts') <> 'number'
    or (select count(*) from jsonb_object_keys(s)) <> 11 then
    raise exception 'FAIL: wrong or unexpected owner snapshot fields';
  end if;
end $$;
reset role;
do $$
begin
  if not exists (select 1 from journekin_internal.admin_audit where action='overview.read' and actor_id=auth.uid() and occurred_at>=transaction_timestamp()) then
    raise exception 'FAIL: successful overview access was not audited';
  end if;
end $$;
rollback;
