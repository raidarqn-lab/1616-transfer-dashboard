begin;
do $$
declare owner_ text; baseline jsonb; after_ jsonb; today_ jsonb; boundary timestamptz; d date; item jsonb; n bigint;
begin
 if ((timestamptz '2026-12-02 02:59:59Z' at time zone 'America/Los_Angeles')+interval '5 hours')::date<>date '2026-12-01'
 or ((timestamptz '2026-12-02 03:00:00Z' at time zone 'America/Los_Angeles')+interval '5 hours')::date<>date '2026-12-02'
 or ((timestamptz '2026-07-02 01:59:59Z' at time zone 'America/Los_Angeles')+interval '5 hours')::date<>date '2026-07-01'
 or ((timestamptz '2026-07-02 02:00:00Z' at time zone 'America/Los_Angeles')+interval '5 hours')::date<>date '2026-07-02'
 then raise exception 'Summer/winter reset mismatch';end if;
 select admin_email into owner_ from transfer_private.portal_control where singleton;
 baseline:=transfer_private.website_analytics_report(jsonb_build_object('staffEmail',owner_,'days',7));
 today_:=transfer_private.website_analytics_report(jsonb_build_object('staffEmail',owner_,'days',1));
 boundary:=(today_->>'from')::timestamptz;
 d:=((now() at time zone 'America/Los_Angeles')+interval '5 hours')::date;
 if today_->>'timezone'<>'server' or boundary<>((d::timestamp-interval '5 hours') at time zone 'America/Los_Angeles')
 or jsonb_array_length(today_->'daily')<>1 or (today_->'daily'->0->>'date')::date<>d then raise exception 'Today range mismatch';end if;
 insert into transfer_private.website_events(id,occurred_at,visitor_id,session_id,event,page,language,source)
 select gen_random_uuid(),t,gen_random_uuid(),gen_random_uuid(),'page_view','home','en','direct'
 from (values(boundary-interval '1 second'),(boundary)) v(t);
 after_:=transfer_private.website_analytics_report(jsonb_build_object('staffEmail',owner_,'days',7));
 for item in select value from jsonb_array_elements(after_->'daily') where (value->>'date')::date in(d-1,d) loop
  select (value->>'visits')::bigint into n from jsonb_array_elements(baseline->'daily') where value->>'date'=item->>'date';
  if (item->>'visits')::bigint<>n+1 then raise exception 'Events around midnight grouped incorrectly';end if;
 end loop;
 after_:=transfer_private.website_analytics_report(jsonb_build_object('staffEmail',owner_,'days',1));
 if (after_->'totals'->>'visits')::bigint<>(today_->'totals'->>'visits')::bigint+1 then raise exception 'Today includes the previous server day';end if;
end $$;
rollback;
select 'Server-time boundary checks passed; fixtures rolled back' as validation;
