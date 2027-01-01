-- Rolling Monday-to-Sunday accountability. Apply after the Passport, scheduler
-- and member service accept the warning category. Never edit a published seat.
begin;
set local lock_timeout='3s';
alter table nova_evidence_private.eligibility
 drop constraint if exists eligibility_category_check,
 add constraint eligibility_category_check check(category in ('canyon','desert','rotation','awards')
    or (category='warning' and automatic));

-- Remember the exact underlying incident keys when a derived case is saved
-- for review. A later decision cannot excuse future failures in the same week.
create table if not exists nova_evidence_private.train_case_incidents(
 decision uuid references nova_evidence_private.eligibility(id),
 incident uuid not null, primary key(decision,incident)
);
create index if not exists train_case_incident_lookup on nova_evidence_private.train_case_incidents(incident);
create table if not exists nova_evidence_private.train_completed_plan(
 game_day date primary key, mode text not null, limits jsonb
);
alter table nova_evidence_private.train_case_incidents enable row level security;
alter table nova_evidence_private.train_completed_plan enable row level security;
revoke all on nova_evidence_private.train_case_incidents,nova_evidence_private.train_completed_plan
 from public,anon,authenticated,service_role;

-- A plan change applies from its server day. Preserve preceding days, even
-- when a preceding day had no confirmed plan. Subsequent edits cannot rewrite it.
create or replace function nova_evidence_private.remember_train_plan()
returns trigger language plpgsql security invoker set search_path='' as $$
declare today date:=(statement_timestamp() at time zone 'Etc/GMT+2')::date;
begin
 if tg_op='UPDATE' and old.mode is not distinct from new.mode and old.limits is not distinct from new.limits then return null;end if;
 insert into nova_evidence_private.train_completed_plan(game_day,mode,limits)
 select coalesce(old.week,new.week)+n,coalesce(old.mode,'unset'),old.limits
 from generate_series(0,5) n where coalesce(old.week,new.week)+n<today
 on conflict(game_day) do nothing;
 return null;
end $$;
create or replace trigger train_plan_history after insert or update of mode,limits or delete
 on nova_evidence_private.duel_week_strategy for each row execute function nova_evidence_private.remember_train_plan();

-- Keep server/day completion, service, UID, exemption and source checks.
-- The saved strategy editor uses win for its explicit push option.
create or replace function nova_evidence_private.train_incidents(as_of date,only_key text default null)
returns table(k text,uid text,w date,incident date,reason text,move_id uuid,award_id uuid,evidence jsonb)
language sql stable security invoker set search_path='' as $$
 with latest as materialized (
  select distinct on (s.player_key,s.metric,s.period_start)
   s.player_key k,s.metric,s.period_start d,s.score points,s.published_at,
   date_trunc('week',s.period_start::timestamp)::date w
  from nova_evidence_private.published_scores s
  join nova_evidence_private.batches b on b.id=s.batch_id
  where s.server='1616' and s.alliance='NvSP' and s.period_start>=date '2026-12-28'
   and s.period_start<as_of and (only_key is null or s.player_key=only_key)
   and ((s.metric='vs' and s.period_type='day' and extract(isodow from s.period_start)<=6)
     or (s.metric='donations' and s.period_type='week' and extract(isodow from s.period_start)=1 and s.period_start+7<=as_of))
   and (b.state='approved' or (b.state='pending_review' and b.notes->>'autoScoreSync'='1'))
  order by s.player_key,s.metric,s.period_start,s.published_at desc,s.id desc
 ), checked as (
  select l.k,p.payload->>'sourceUid' uid,l.w,
   case when l.metric='vs' then l.d else l.w+6 end incident,
   case when l.metric='donations' then
     case when l.points<35000 and l.published_at>=(l.w+interval '7 days 2 hours') at time zone 'UTC' then 'donations-under' end
    when plan.mode in ('conserve','hold','win') then
     case when l.published_at>=(l.d+interval '1 day 2 hours') at time zone 'UTC' and l.points<(plan.limits->plan.mode->(l.d-l.w)->>'min')::numeric then 'vs-under'
      when l.d<l.w+4 and plan.mode in ('conserve','hold') and
       l.points>(plan.limits->plan.mode->(l.d-l.w)->>'max')::numeric then 'vs-over' end
   end reason,l.points,plan.mode,plan.limits->plan.mode->(l.d-l.w) bounds
  from latest l join transfer_private.portal_records p on p.key=l.k and p.kind='players'
  left join nova_evidence_private.duel_week_strategy current_plan on current_plan.week=l.w
  left join nova_evidence_private.train_completed_plan history on history.game_day=l.d
  cross join lateral (select coalesce(history.mode,current_plan.mode) as mode,
    case when history.game_day is not null then history.limits else current_plan.limits end limits) plan
  where l.points>=0 and nova_evidence_private.is_current_nvsp(p.payload)
   and nullif(p.payload->>'sourceUid','') is not null
   and not exists(select from transfer_private.portal_records other where other.kind='players'
    and other.key<>p.key and other.payload->>'sourceUid'=p.payload->>'sourceUid'
    and coalesce(other.payload->>'deleted','false')<>'true' and coalesce(other.payload->>'status','')<>'deleted'
    and nullif(other.payload->>'mergedInto','') is null)
   and nova_evidence_private.score_in_service(l.k,l.d,l.metric,l.points)
   and not exists(select from nova_evidence_private.donation_excuses de
    where l.metric='donations' and de.player_key=l.k and de.week=l.w and de.protected)
   and not exists(select from nova_evidence_private.vs_train_protection v
    where l.metric='vs' and v.player_key=l.k and v.game_day=l.d and v.protected)
 )
 , incidents as (
 select c.*,md5(jsonb_build_array('move',k,uid,incident,reason)::text)::uuid incident_key,
  md5(jsonb_build_array('awards',k,uid,w)::text)::uuid old_award
 from checked c where c.reason is not null
 )
 select i.k,i.uid,i.w,i.incident,i.reason,i.incident_key,i.old_award,
  jsonb_build_object('date',i.incident,'week',i.w,'reason',i.reason,
   'strategy',case when i.reason<>'donations-under' then i.mode end,'score',i.points,
   'limit',case when i.reason='donations-under' then 35000
     else (i.bounds->>(case when i.reason='vs-over' then 'max' else 'min' end))::numeric end)
 from incidents i
 where not exists(select from nova_evidence_private.eligibility old
   where old.id in (i.incident_key,i.old_award) and old.revoked_at is not null)
 and not exists(select from nova_evidence_private.train_case_incidents recorded
   join nova_evidence_private.eligibility e on e.id=recorded.decision
   where recorded.incident=i.incident_key and e.revoked_at is not null)
$$;

-- One decision per affected week. Calendar windows never count a clean
-- week as an incident or turn a missed reading into zero.
create or replace function nova_evidence_private.train_decisions(as_of date,only_key text default null)
returns table(k text,uid text,w date,incident date,why text,days int,case_id uuid,move_id uuid,
 incident_keys uuid[],incidents jsonb,evidence jsonb)
language sql stable security invoker set search_path='' as $$
 with weekly as materialized (
  select i.k,i.uid,i.w,max(i.incident) incident,count(*) total,
   case when bool_or(i.reason='donations-under') and bool_or(i.reason like 'vs-%') then 'performance'
     when count(distinct i.reason)>1 then 'vs-strategy' else min(i.reason) end why,
   array_agg(i.move_id order by i.incident) incident_keys,
   jsonb_agg(jsonb_build_object('date',i.incident,'reason',i.reason) order by i.incident) incidents,
   jsonb_agg(i.evidence order by i.incident) evidence
  from nova_evidence_private.train_incidents(as_of,only_key) i group by i.k,i.uid,i.w
 ), windows as (
  select a.*,count(*) over recent affected,lag(a.w) over calendar previous,
   lag(a.evidence,1,'[]'::jsonb) over calendar e1,
   lag(a.evidence,2,'[]'::jsonb) over calendar e2,
   lag(a.evidence,3,'[]'::jsonb) over calendar e3
  from weekly a window calendar as (partition by a.k,a.uid order by a.w),
   recent as (calendar range between interval '21 days' preceding and current row)
 ), ranked as (
  select x.*,case when affected=4 then 21 when total>=3 or affected>=3 then 14
    when total=2 or previous=x.w-7 then 7 else 0 end days,
   (case when affected=4 then e3||e2||e1 when affected=3 then e2||e1
       when previous=x.w-7 then e1 else '[]'::jsonb end)||x.evidence proof
  from windows x
 )
 select r.k,r.uid,r.w,r.incident,r.why,r.days,
  md5(jsonb_build_array('weekly',r.k,r.uid,r.w,r.days,r.proof)::text)::uuid,
  md5(jsonb_build_array('queue',r.k,r.uid,r.w,r.days,r.proof)::text)::uuid,
  r.incident_keys,r.incidents,r.proof from ranked r
$$;

create or replace function nova_evidence_private.link_train_case()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.automatic and new.category in ('warning','awards','rotation') then
  insert into nova_evidence_private.train_case_incidents(decision,incident)
  select new.id,unnest(d.incident_keys)
   from nova_evidence_private.train_decisions((clock_timestamp() at time zone 'Etc/GMT+2')::date,new.player_key) d
   where d.uid=new.source_uid and new.id in (d.case_id,d.move_id);
  if not found then raise exception 'Train evidence changed. Refresh before reviewing.';end if;
 end if;
 return null;
end $$;
create or replace trigger train_case_snapshot after insert on nova_evidence_private.eligibility
 for each row execute function nova_evidence_private.link_train_case();

create or replace function nova_evidence_private.train_restrictions(as_of date)
returns jsonb language sql stable security invoker set search_path='' as $$
 with decisions as materialized (select * from nova_evidence_private.train_decisions(as_of)),
 awards as (
  select k,w+7 begins,w+7+days ends,'all' award,why reason,incidents,days=21 review_required
   from decisions where days>0
  union all
  select e.player_key,coalesce(e.starts_on,(e.recorded_at at time zone 'Etc/GMT+2')::date),
   e.eligible_on,e.award,e.reason,'[]'::jsonb,false
   from nova_evidence_private.eligibility e join transfer_private.portal_records p
    on p.kind='players' and p.key=e.player_key and e.source_uid is not distinct from nullif(p.payload->>'sourceUid','')
    and nova_evidence_private.is_current_nvsp(p.payload)
   where e.category='awards' and not e.automatic and e.revoked_at is null and e.eligible_on>as_of
 )
 select jsonb_build_object(
  'rotationPenalties',coalesce((select jsonb_agg(jsonb_build_object('id',move_id,'playerKey',k,
   'week',w,'date',w+7,'incidentOn',incident,'reason',why) order by w,k collate "C")
   from decisions where days>0),'[]'::jsonb),
  'trainWarnings',coalesce((select jsonb_agg(jsonb_build_object('playerKey',k,'week',w,'end',w+28,
    'reason',why,'incidents',incidents) order by w,k) from decisions where days=0 and w+28>as_of),'[]'::jsonb),
  'awardBans',coalesce((select jsonb_agg(jsonb_build_object('playerKey',k,'start',begins,'end',ends,
   'award',award,'reason',reason,'incidents',incidents,'reviewRequired',review_required)
   order by begins,k) from awards where ends>as_of),'[]'::jsonb))
$$;

create or replace function nova_evidence_private.eligibility_trains(k text,today date)
returns setof nova_evidence_private.eligibility language plpgsql stable security invoker set search_path='' as $$
declare d nova_evidence_private.eligibility; v record; snapshot jsonb; moved boolean:=false;
begin
 for v in select * from nova_evidence_private.train_decisions(today,k) x order by x.w desc loop
  if v.days>0 and v.w+7<=today then moved:=true;end if;
  d.eligible_on:=v.w+case when v.days=0 then 28 else 7+v.days end;
  if d.eligible_on<=today then continue;end if;
  d.id:=v.case_id;d.player_key:=k;d.source_uid:=v.uid;d.automatic:=true;d.version:=1;
  d.category:=case when v.days=0 then 'warning' else 'awards' end;
  d.award:=case when v.days>0 then 'all' end;d.reason:=v.why;
  d.starts_on:=case when v.days>0 then v.w+7 end;
  d.recorded_by:='Train scheduler';return next d;
 end loop;
 if not moved then return;end if;
 snapshot:=nova_evidence_private.train_position(k,today,nova_evidence_private.train_restrictions(today)->'rotationPenalties');
 if snapshot is not null then
  d.id:=(snapshot->>'id')::uuid;d.player_key:=k;d.automatic:=true;d.version:=1;
  select payload->>'sourceUid' into d.source_uid from transfer_private.portal_records where kind='players' and key=k;
  d.category:='rotation';d.award:=null;d.reason:=snapshot->>'reason';d.starts_on:=null;d.eligible_on:='infinity';
  d.incident_on:=(snapshot->>'incidentOn')::date;d.queue_position:=(snapshot->>'position')::integer;
  d.recorded_by:='Train scheduler';return next d;
 end if;
end $$;

-- Preserve the existing storm projection, route checks and identity guard.
do $patch$
declare src text; a int; b int; anchor text;
begin
 src:=pg_get_functiondef('nova_evidence_private.member_incident(nova_evidence_private.eligibility,date)'::regprocedure);
 if strpos(src,'train_decisions(')=0 then
  a:=strpos(src,$m$if d.category in ('awards','rotation') then$m$);
  b:=strpos(src,$m$elsif d.category in ('canyon','desert') then$m$);
  if a=0 or b<=a then raise exception 'Review incident projection';end if;
  execute left(src,a-1)||$m$if d.category in ('warning','awards','rotation') then
   select jsonb_build_object('evidence',x.evidence) into details
    from nova_evidence_private.train_decisions(as_of,d.player_key) x
    where x.uid=d.source_uid and d.id in (x.case_id,x.move_id);
   if details is not null then return details;end if;
 $m$||substr(src,b);
 end if;
 src:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 anchor:=$m$'awardBans',coalesce(restrictions->'awardBans','[]'::jsonb)$m$;
 if strpos(src,'trainWarnings')=0 then
  if cardinality(string_to_array(src,anchor))<>2 then raise exception 'Review train scheduler';end if;
  execute replace(src,anchor,$m$'trainWarnings',coalesce(restrictions->'trainWarnings','[]'::jsonb),
  $m$||anchor);
 end if;
 src:=pg_get_functiondef('nova_evidence_private.eligibility_action(text,jsonb,text,text)'::regprocedure);
 if strpos(src,'reviewRequired')=0 then
  anchor:=$m$'position',e.current_position,'startsOn',e.effective_start,$m$;
  if cardinality(string_to_array(src,anchor))<>2 or strpos(src,'member_incident(e.decision,today)')=0
    or strpos(src,'values(d.id,d.version,actor,op,to_jsonb(d));')=0 then raise exception 'Review eligibility action';end if;
  src:=replace(src,anchor,anchor||$m$
   'reviewRequired',coalesce(e.automatic and e.category='awards' and e.eligible_on-e.effective_start=21,false),$m$);
  -- Recalculate the active consequences in the response to a successful appeal.
  execute replace(src,'values(d.id,d.version,actor,op,to_jsonb(d));',
   'values(d.id,d.version,actor,op,to_jsonb(d)); if d.revoked_at is not null then sources:=null;end if;');
 end if;
end $patch$;

revoke all on function nova_evidence_private.train_incidents(date,text),
 nova_evidence_private.train_decisions(date,text),nova_evidence_private.remember_train_plan(),
 nova_evidence_private.link_train_case() from public,anon,authenticated,service_role;
commit;
