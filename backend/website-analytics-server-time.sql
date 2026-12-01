-- Match Frontier Desk serverDate(): Pacific wall time plus five hours.
-- Server midnight is 19:00 Pacific, including daylight-saving changes.
begin;
create or replace function transfer_private.website_analytics_report(args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare days_ integer; since_ timestamptz; until_ timestamptz:=clock_timestamp(); start_day date;
 result jsonb; daily jsonb; languages_ jsonb; sources_ jsonb; started_ timestamptz;
begin
 if not exists(select 1 from transfer_private.portal_control where singleton and admin_email=lower(args->>'staffEmail')) then
  return '{"error":"Access denied"}';
 end if;
 if coalesce(args->>'days','') not in ('1','7','30','90') then return '{"error":"Choose a valid date range"}';end if;
 days_:=(args->>'days')::integer;
 start_day:=((until_ at time zone 'America/Los_Angeles')+interval '5 hours')::date-(days_-1);
 since_:=(start_day::timestamp-interval '5 hours') at time zone 'America/Los_Angeles';
 select started_at into started_ from transfer_private.website_analytics_config where singleton;
 with e as (select * from transfer_private.website_events where occurred_at>=since_ and occurred_at<=until_),
 starts as (select distinct session_id from e where event='application_start')
 select jsonb_build_object('visitors',count(distinct visitor_id),'visits',count(distinct session_id),
 'pageViews',count(*) filter(where event='page_view'),
 'starts',(select count(*) from starts),
 'completedVisits',(select count(distinct session_id) from e where event='application_submitted' and session_id in(select session_id from starts)),
 'lookups',count(distinct session_id) filter(where event='application_lookup'),
 'edits',count(distinct session_id) filter(where event='application_edit')) into result from e;
 -- Received applications are authoritative saved rows, not browser reports.
 result:=result||jsonb_build_object('applicationsReceived',(select count(*) from transfer_private.applications
 where created_at>=since_ and created_at<=until_ and coalesce(payload->>'transferWindow',payload->>'applicationSeason',payload->>'season','5')='5'));
 with dates as(select generate_series(start_day::timestamp,((until_ at time zone 'America/Los_Angeles')+interval '5 hours')::date::timestamp,interval '1 day')::date as date_key),
 e as(select ((occurred_at at time zone 'America/Los_Angeles')+interval '5 hours')::date as date_key,count(distinct session_id) visits,count(distinct visitor_id) visitors,
 count(distinct session_id) filter(where event='application_start') starts from transfer_private.website_events
 where occurred_at>=since_ and occurred_at<=until_ group by 1),
 a as(select ((created_at at time zone 'America/Los_Angeles')+interval '5 hours')::date as date_key,count(*) applications from transfer_private.applications
 where created_at>=since_ and created_at<=until_ and coalesce(payload->>'transferWindow',payload->>'applicationSeason',payload->>'season','5')='5' group by 1)
 select jsonb_agg(jsonb_build_object('date',d.date_key,'visits',coalesce(e.visits,0),'visitors',coalesce(e.visitors,0),'starts',coalesce(e.starts,0),'applications',coalesce(a.applications,0)) order by d.date_key)
 into daily from dates d left join e using(date_key) left join a using(date_key);
 -- One most-recent selected language per visit; one first-touch source per visit.
 with selected as(select distinct on(session_id) session_id,language from transfer_private.website_events
 where occurred_at>=since_ and occurred_at<=until_ and language<>'unknown' order by session_id,occurred_at desc),
 counts as(select language,count(*) visits from selected group by language)
 select coalesce(jsonb_agg(to_jsonb(counts) order by visits desc,language),'[]') into languages_ from counts;
 with selected as(select distinct on(session_id) session_id,source from transfer_private.website_events
 where occurred_at>=since_ and occurred_at<=until_ order by session_id,occurred_at),
 counts as(select source,count(*) visits from selected group by source)
 select coalesce(jsonb_agg(to_jsonb(counts) order by visits desc,source),'[]') into sources_ from counts;
 return jsonb_build_object('ok',true,'days',days_,'timezone','server','serverDayBoundary','19:00 America/Los_Angeles','from',since_,'to',until_,
 'trackingSince',started_,'totals',result,'daily',daily,'languages',languages_,'sources',sources_);
end $$;
revoke all on function transfer_private.website_analytics_report(jsonb) from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
