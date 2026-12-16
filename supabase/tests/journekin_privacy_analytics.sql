-- Test against deployed migration as maintainer; all simulated consent/activity/audit writes roll back.
begin;
do $$ declare uid uuid; begin
 select id into uid from auth.users u where email_confirmed_at is not null and not exists(select 1 from journekin_internal.platform_admins a where a.user_id=u.id) limit 1;
 if uid is null then raise exception 'Verified ordinary account required for regression test'; end if;
 perform set_config('request.jwt.claim.sub',uid::text,true);
end $$;
set local role authenticated;
do $$ begin
 perform public.journekin_set_analytics_preference(false);
 if public.journekin_analytics_preference() or public.journekin_record_activity('home') then raise exception 'Consent default/withdrawal failed'; end if;
 if not public.journekin_set_analytics_preference(true) then raise exception 'Opt-in failed'; end if;
 perform public.journekin_record_activity('map');
 perform public.journekin_record_activity('map');
 perform public.journekin_record_activity('passport');
 begin
  perform public.journekin_record_activity('private-trip-id');
  raise exception 'Invalid event accepted';
 exception when invalid_parameter_value then null; end;
 begin
  perform public.journekin_admin_analytics();
  raise exception 'Ordinary account read analytics';
 exception when insufficient_privilege then null; end;
 begin
  perform count(*) from journekin_internal.analytics_daily;
  raise exception 'Ordinary account read private analytics table';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
 if (select count(*) from journekin_internal.analytics_daily where user_id=auth.uid())<>2 then raise exception 'Daily deduplication failed'; end if;
end $$;
set local role authenticated;
do $$ begin
 perform public.journekin_set_analytics_preference(false);
 if public.journekin_record_activity('map') then raise exception 'Activity accepted after withdrawal'; end if;
end $$;
reset role;
do $$ begin
 if exists(select 1 from journekin_internal.analytics_daily where user_id=auth.uid()) then raise exception 'Withdrawal failed to erase activity'; end if;
 perform set_config('request.jwt.claim.sub',(select user_id::text from journekin_internal.platform_admins where role='owner' limit 1),true);
end $$;
set local role authenticated;
do $$ declare s jsonb; begin
 s:=public.journekin_admin_analytics();
 if jsonb_typeof(s->'daily_active_accounts') <> 'number' or not (s ? 'features_30d' and s ? 'returning_week_accounts') or (select count(*) from jsonb_object_keys(s))<>9 then raise exception 'Unexpected analytics payload'; end if;
end $$;
reset role;
do $$ begin
 if not exists(select 1 from journekin_internal.admin_audit where actor_id=auth.uid() and action='analytics.read' and occurred_at>=transaction_timestamp()) then raise exception 'Missing audit'; end if;
 if not exists(select 1 from cron.job where jobname='journekin-analytics-retention' and active) then raise exception 'Retention job missing'; end if;
end $$;
set local role anon;
do $$ begin
 begin
 perform public.journekin_record_activity('map');
 raise exception 'Anonymous activity accepted';
 exception when insufficient_privilege then null; end;
 begin
 perform public.journekin_admin_analytics();
 raise exception 'Anonymous analytics access';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
