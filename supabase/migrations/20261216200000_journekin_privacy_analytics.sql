-- Additive, first-party, opt-in measurement. No family content or client-supplied IDs.
create table journekin_internal.analytics_consent (
 user_id uuid primary key references auth.users(id) on delete cascade,
 enabled boolean not null default false,
 changed_at timestamptz not null default now()
);
create table journekin_internal.analytics_daily (
 user_id uuid not null references auth.users(id) on delete cascade,
 activity_day date not null,
 feature text not null check(feature in ('home','map','trips','passport','settings')),
 primary key(user_id,activity_day,feature)
);
create index analytics_daily_day on journekin_internal.analytics_daily(activity_day);
alter table journekin_internal.analytics_consent enable row level security;
alter table journekin_internal.analytics_daily enable row level security;
revoke all on journekin_internal.analytics_consent, journekin_internal.analytics_daily from public, anon, authenticated, service_role;
alter table journekin_internal.admin_audit drop constraint admin_audit_action_check;
alter table journekin_internal.admin_audit add constraint admin_audit_action_check check(action in ('overview.read','analytics.read'));

create function public.journekin_analytics_preference()
returns boolean language sql stable security definer set search_path = '' as $$
 select coalesce((select enabled from journekin_internal.analytics_consent where user_id=auth.uid()),false);
$$;
create function public.journekin_set_analytics_preference(p_enabled boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
 if actor is null or p_enabled is null or not exists(select 1 from auth.users where id=actor and email_confirmed_at is not null) then
  raise exception 'Verified account required' using errcode='42501';
 end if;
 insert into journekin_internal.analytics_consent(user_id,enabled) values(actor,p_enabled)
 on conflict(user_id) do update set enabled=excluded.enabled,changed_at=now();
 if not p_enabled then
  delete from journekin_internal.analytics_daily where user_id=actor;
 end if;
 return p_enabled;
end $$;
create function public.journekin_record_activity(p_feature text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); allowed boolean;
begin
 if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if p_feature is null or p_feature not in ('home','map','trips','passport','settings') then
  raise exception 'Unsupported activity' using errcode='22023';
 end if;
 -- Lock consent so a concurrent withdrawal cannot leave an event behind.
 select enabled into allowed from journekin_internal.analytics_consent where user_id=actor for update;
 if allowed is distinct from true then return false; end if;
 insert into journekin_internal.analytics_daily(user_id,activity_day,feature)
 values(actor,(now() at time zone 'UTC')::date,p_feature) on conflict do nothing;
 return true;
end $$;
create function public.journekin_admin_analytics()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); today date := (now() at time zone 'UTC')::date; snapshot jsonb;
begin
 if actor is null or not exists(select 1 from journekin_internal.platform_admins a join auth.users u on u.id=a.user_id where a.user_id=actor and u.email_confirmed_at is not null) then
  raise exception 'Platform administrator access required' using errcode='42501';
 end if;
 insert into journekin_internal.admin_audit(actor_id,action) values(actor,'analytics.read');
 with recent as (select distinct user_id from journekin_internal.analytics_daily where activity_day between today-6 and today),
 prior as (select distinct user_id from journekin_internal.analytics_daily where activity_day between today-13 and today-7),
 monthly as (select distinct user_id from journekin_internal.analytics_daily where activity_day between today-29 and today)
 select jsonb_build_object(
 'generated_at',now(),'utc_date',today,
 'opted_in_accounts',(select count(*) from journekin_internal.analytics_consent where enabled),
 'daily_active_accounts',(select count(distinct user_id) from journekin_internal.analytics_daily where activity_day=today),
 'monthly_active_accounts',(select count(*) from monthly),
 'prior_week_active_accounts',(select count(*) from prior),
 'returning_week_accounts',(select count(*) from prior join recent using(user_id)),
 'active_family_atlases_30d',(select count(distinct a.id) from monthly m join public.atlas_members am on am.user_id=m.user_id join public.atlases a on a.id=am.atlas_id where a.type='family'),
 'features_30d',(select coalesce(jsonb_object_agg(f.feature,f.accounts),'{}'::jsonb) from (select feature,count(distinct user_id) accounts from journekin_internal.analytics_daily where activity_day between today-29 and today group by feature) f)
 ) into snapshot;
 return snapshot;
end $$;
revoke all on function public.journekin_analytics_preference(),public.journekin_set_analytics_preference(boolean),public.journekin_record_activity(text),public.journekin_admin_analytics() from public,anon,authenticated,service_role;
grant execute on function public.journekin_analytics_preference(),public.journekin_set_analytics_preference(boolean),public.journekin_record_activity(text),public.journekin_admin_analytics() to authenticated;

-- Native scheduled retention, no external processor. Fail closed if unavailable.
create extension if not exists pg_cron;
select cron.schedule('journekin-analytics-retention','17 3 * * *',
 $$delete from journekin_internal.analytics_daily where activity_day < (now() at time zone 'UTC')::date-89$$);
do $$ begin
 if has_schema_privilege('authenticated','journekin_internal','USAGE')
 or has_schema_privilege('anon','journekin_internal','USAGE')
 or has_function_privilege('anon','public.journekin_record_activity(text)','EXECUTE')
 or has_function_privilege('anon','public.journekin_admin_analytics()','EXECUTE')
 or has_table_privilege('authenticated','journekin_internal.analytics_daily','SELECT,INSERT,UPDATE,DELETE')
 then raise exception 'Unsafe analytics grants'; end if;
end $$;
