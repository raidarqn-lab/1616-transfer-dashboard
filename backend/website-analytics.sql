-- Anonymous website events; reports stay behind the existing owner sign-in.
begin;
create table if not exists transfer_private.website_analytics_config (
 singleton boolean primary key default true check(singleton),
 started_at timestamptz not null default clock_timestamp()
);
insert into transfer_private.website_analytics_config(singleton) values(true) on conflict do nothing;
create table if not exists transfer_private.website_events (
 id uuid primary key,
 occurred_at timestamptz not null default clock_timestamp(),
 visitor_id uuid not null,
 session_id uuid not null,
 event text not null check(event in ('page_view','language_selected','application_start','application_submitted','application_lookup','application_edit')),
 page text not null check(page in ('home','application')),
 language text not null check(language in ('unknown','en','fr','de','es','pt','ko','vi','ar','zh-CN','zh-TW','pl')),
 source text not null check(source in ('direct','discord','facebook','google','other'))
);
create index if not exists website_events_time on transfer_private.website_events(occurred_at);
create index if not exists website_events_session_time on transfer_private.website_events(session_id,occurred_at);
alter table transfer_private.website_events enable row level security;
alter table transfer_private.website_analytics_config enable row level security;
revoke all on transfer_private.website_events,transfer_private.website_analytics_config from public,anon,authenticated;

create or replace function public.record_website_event(event_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare h jsonb; sid uuid; vid uuid; eid uuid; n integer;
begin
 h:=coalesce(nullif(current_setting('request.headers',true),'')::jsonb,'{}');
 if coalesce(h->>'origin','') not in ('https://join1616.com','https://www.join1616.com','https://raidarqn-lab.github.io') then
  return '{"ok":false}';
 end if;
 if jsonb_typeof(event_data) is distinct from 'object' or octet_length(event_data::text)>1024 or
 exists(select 1 from jsonb_object_keys(event_data) k where k not in ('id','visitor','session','event','page','language','source')) then return '{"ok":false}';end if;
 if coalesce(event_data->>'event','') not in ('page_view','language_selected','application_start','application_submitted','application_lookup','application_edit') or
 coalesce(event_data->>'page','') not in ('home','application') or
 coalesce(event_data->>'language','') not in ('unknown','en','fr','de','es','pt','ko','vi','ar','zh-CN','zh-TW','pl') or
 coalesce(event_data->>'source','') not in ('direct','discord','facebook','google','other') then return '{"ok":false}';end if;
 begin sid:=(event_data->>'session')::uuid;vid:=(event_data->>'visitor')::uuid;eid:=(event_data->>'id')::uuid;
 exception when invalid_text_representation then return '{"ok":false}';end;
 if sid is null or vid is null or eid is null then return '{"ok":false}';end if;
 -- Serialize the bounded collector, so parallel requests cannot evade its caps.
 perform pg_advisory_xact_lock(1616,505);
 if exists(select 1 from transfer_private.website_events where id=eid) then return '{"ok":true}';end if;
 select count(*) into n from transfer_private.website_events where session_id=sid and occurred_at>now()-interval '1 day';
 if n>=100 then return '{"ok":false}';end if;
 select count(*) into n from transfer_private.website_events where occurred_at>now()-interval '1 day';
 if n>=50000 then return '{"ok":false}';end if;
 insert into transfer_private.website_events(id,visitor_id,session_id,event,page,language,source)
 values(eid,vid,sid,event_data->>'event',event_data->>'page',event_data->>'language',event_data->>'source');
 return '{"ok":true}';
end $$;
revoke all on function public.record_website_event(jsonb) from public,anon,authenticated;
grant execute on function public.record_website_event(jsonb) to anon;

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
-- Reuse the existing authenticated, identity-verified hub route.
do $$declare definition text;begin
 definition:=pg_get_functiondef('public.nova_hub_store(text,jsonb)'::regprocedure);
 if position('transfer_private.website_analytics_report' in definition)=0 then
  definition:=regexp_replace(definition,'\mbegin\M',E'begin\nif action=''hub-content-list'' and args->>''kind''=''website-analytics'' then return transfer_private.website_analytics_report(args);end if;','i');
  execute definition;
 end if;
end $$;
notify pgrst,'reload schema';
commit;
