begin;
set local lock_timeout='3s';

-- Only completed server days and weeks with a recorded reading qualify.
-- No changes to scores, historical HR notes, or published seats.
create or replace function nova_evidence_private.train_violations(as_of date,only_key text default null)
returns table(k text,uid text,w date,incident date,reason text,move_id uuid,award_id uuid)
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
   end reason
  from latest l join transfer_private.portal_records p on p.key=l.k and p.kind='players'
  left join nova_evidence_private.duel_week_strategy plan on plan.week=l.w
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
 select c.*,md5(jsonb_build_array('move',k,uid,incident,reason)::text)::uuid,
  md5(jsonb_build_array('awards',k,uid,w)::text)::uuid
 from checked c where c.reason is not null
$$;

-- Shared by the staff scheduler and the private, single-player projection.
create or replace function nova_evidence_private.train_restrictions(as_of date)
returns jsonb language sql stable security invoker set search_path='' as $$
 with violations as materialized (
  select v.*,r.revoked_at is null move_ok,a.revoked_at is null award_ok
  from nova_evidence_private.train_violations(as_of) v
  left join nova_evidence_private.eligibility r on r.id=v.move_id
  left join nova_evidence_private.eligibility a on a.id=v.award_id
 ), awards as (
  select k,w+7 begins,w+21 ends,'all' award,
   case when bool_or(reason='donations-under') and bool_or(reason like 'vs-%') then 'performance' when count(distinct reason)>1 then 'vs-strategy' else min(reason) end reason,
   jsonb_agg(jsonb_build_object('date',incident,'reason',reason) order by incident) incidents
  from violations where award_ok group by k,w
  union all
  select e.player_key,coalesce(e.starts_on,(e.recorded_at at time zone 'Etc/GMT+2')::date),
   e.eligible_on,e.award,e.reason,'[]'::jsonb
  from nova_evidence_private.eligibility e join transfer_private.portal_records p
   on p.kind='players' and p.key=e.player_key and e.source_uid is not distinct from nullif(p.payload->>'sourceUid','')
   and nova_evidence_private.is_current_nvsp(p.payload)
  where e.category='awards' and not e.automatic and e.revoked_at is null and e.eligible_on>as_of
 )
 select jsonb_build_object(
  'rotationPenalties',coalesce((select jsonb_agg(jsonb_build_object('id',move_id,'playerKey',k,
   'week',w,'date',incident+1,'incidentOn',incident,'reason',reason) order by incident,k collate "C")
   from violations where move_ok),'[]'::jsonb),
  'awardBans',coalesce((select jsonb_agg(jsonb_build_object('playerKey',k,'start',begins,'end',ends,
   'award',award,'reason',reason,'incidents',incidents) order by begins,k) from awards where ends>as_of),'[]'::jsonb))
$$;

-- Match rotationQueue: place a confirmed move before rides on its effective
-- date, never turn a move into a ride, and replay pre-cutover deferrals.
create or replace function nova_evidence_private.train_position(target text,as_of date,moves jsonb)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare q text[]; base date; ev record; current_move jsonb; waiting text[]:='{}'; head text;
begin
 select t.rotation_start,array(
  select p.key from transfer_private.portal_records p
  left join lateral (select min(i) seq from jsonb_array_elements_text(t.rotation_order) with ordinality a(x,i) where x=p.key) initial on true
  where p.kind='players' and nova_evidence_private.is_current_nvsp(p.payload)
   and not coalesce((t.leadership_overrides->>p.key)::boolean,p.payload->>'allianceRank'='R4'
     or nova_evidence_private.has_r3_plus(p.key,p.payload->>'allianceRank'),false)
  order by initial.seq nulls last,lower(p.payload->>'name'),p.key
 ) into base,q from nova_evidence_private.train_settings t where t.id;
 if array_position(q,target) is null then return null;end if;
 for ev in
  with rides as materialized (
   select distinct (r->>'date')::date dt,r->>'playerKey' who
   from nova_evidence_private.train_combined_history(as_of) r
   where r->>'slot'='2' and r->>'status' in ('scheduled','completed','recorded')
    and coalesce(r->>'trainType','')<>'purchased' and extract(isodow from (r->>'date')::date)<>1
    and (r->>'date')::date>=base
  ), events as (
   select dt,1 phase,who,null::jsonb item from rides where dt<as_of
   union all
   select (m->>'date')::date,0,m->>'playerKey',m from jsonb_array_elements(moves) m
   union all
   select greatest((h->>'date')::date,b.dt),case when b.dt is null then 0 else 2 end,
    h->>'playerKey',null::jsonb
   from jsonb_array_elements(nova_evidence_private.train_hold_over(date '2026-12-27')) h
   left join lateral (select max(dt) dt from rides where who=h->>'playerKey'
     and dt between (h->>'week')::date and (h->>'week')::date+6) b on true
   where h->>'week'>='2026-12-21' and h->>'firstDate'<h->>'date'
  )
  select * from events where who=any(q) and dt>=base and (dt<as_of or (phase=0 and dt=as_of))
  order by dt,phase,who collate "C"
 loop
  if ev.phase=2 then waiting:=array_append(waiting,ev.who);
  else
   q:=array_append(array_remove(q,ev.who),ev.who);
   if ev.who=target then current_move:=ev.item;end if;
  end if;
  while q[1]=any(waiting) loop
   head:=q[1]; waiting:=array_remove(waiting,head); q:=array_append(q[2:],head);
  end loop;
 end loop;
 return current_move||jsonb_build_object('position',array_position(q,target));
end $$;

create or replace function nova_evidence_private.eligibility_trains(k text,today date)
returns setof nova_evidence_private.eligibility language plpgsql stable security invoker set search_path='' as $$
declare d nova_evidence_private.eligibility; v record; snapshot jsonb;
begin
 -- Most players have no violation. Avoid queue replay in that case.
 if not exists(select from nova_evidence_private.train_violations(today,k)) then return;end if;
 for v in select x.uid,x.w,x.award_id,case when bool_or(x.reason='donations-under') and bool_or(x.reason like 'vs-%') then 'performance' when count(distinct x.reason)>1 then 'vs-strategy' else min(x.reason) end why
   from nova_evidence_private.train_violations(today,k) x where x.w+21>today
   group by x.uid,x.w,x.award_id order by x.w desc loop
  d.id:=v.award_id;d.player_key:=k;d.source_uid:=v.uid;d.automatic:=true;d.version:=1;
  d.category:='awards';d.award:='all';d.reason:=v.why;d.starts_on:=v.w+7;d.eligible_on:=v.w+21;
  d.recorded_by:='Train scheduler';return next d;
 end loop;
 snapshot:=nova_evidence_private.train_position(k,today,nova_evidence_private.train_restrictions(today)->'rotationPenalties');
 if snapshot is not null then
  d.id:=(snapshot->>'id')::uuid;d.player_key:=k;d.automatic:=true;d.version:=1;
  select payload->>'sourceUid' into d.source_uid from transfer_private.portal_records where kind='players' and key=k;
  d.category:='rotation';d.award:=null;d.reason:=snapshot->>'reason';d.starts_on:=null;d.eligible_on:='infinity';
  d.incident_on:=(snapshot->>'incidentOn')::date;d.queue_position:=(snapshot->>'position')::integer;
  d.recorded_by:='Train scheduler';return next d;
 end if;
end $$;
revoke all on function nova_evidence_private.train_violations(date,text),
 nova_evidence_private.train_restrictions(date),nova_evidence_private.train_position(text,date,jsonb),
 nova_evidence_private.eligibility_trains(text,date) from public,anon,authenticated,service_role;

-- A final write guard covers gifts and stale clients. A previously published
-- player on the same departure can remain, including on a status-only edit.
create or replace function nova_evidence_private.check_train_awards()
returns trigger language plpgsql security invoker set search_path='' as $$
declare bans jsonb; seat record; today date:=(statement_timestamp() at time zone 'Etc/GMT+2')::date;
begin
 if new.published is null or new.week+6<today or new.week<date '2027-01-04' then return new;end if;
 for seat in
  select (r->>'day')::int day_idx,person.val k from jsonb_array_elements(new.published->'rows') r
   cross join lateral (values ('playerKey',r->>'playerKey'),('giftPlayerKey',r->>'giftPlayerKey')) person(field,val)
  where coalesce(r->>'slot','1')='1' and nullif(person.val,'') is not null
   and new.week+(r->>'day')::int>=today
   and not exists(select from jsonb_array_elements(old.published->'rows') prior
    where prior->>'day'=r->>'day' and coalesce(prior->>'slot','1')='1' and prior->>person.field=person.val)
 loop
  if bans is null then bans:=nova_evidence_private.train_restrictions(today)->'awardBans';end if;
  if exists(select from jsonb_array_elements(bans) b where b->>'playerKey'=seat.k
    and (b->>'award'='all' or seat.day_idx=0)
    and new.week+seat.day_idx>=(b->>'start')::date and new.week+seat.day_idx<(b->>'end')::date)
  then raise exception 'Awards Train restriction changed. Refresh Player bans before publishing.';end if;
 end loop;
 return new;
end $$;
revoke all on function nova_evidence_private.check_train_awards() from public,anon,authenticated,service_role;
create or replace trigger eligibility_awards before insert or update of published on nova_evidence_private.train_weeks
 for each row execute function nova_evidence_private.check_train_awards();

-- Enrich only the authorised leadership load. Member-trains stays unchanged.
do $patch$
declare src text:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 anchor text:=$a$'holdOver',nova_evidence_private.train_hold_over(least(today,w+6))$a$;
begin
 if strpos(src,'eligibility-train-v1')>0 then return;end if;
 if cardinality(string_to_array(src,anchor))<>2 or cardinality(string_to_array(src,'if action=''train-load'' then'))<>2
  or strpos(src,'can_edit')=0 then raise exception 'Review current scheduler routing';end if;
 src:=replace(src,'declare leaders jsonb;', 'declare leaders jsonb; restrictions jsonb; -- eligibility-train-v1'||chr(10));
 if strpos(src,'eligibility-train-v1')=0 then raise exception 'Review scheduler declarations';end if;
 src:=replace(src,'if action=''train-load'' then',$a$if action='train-load' then
  if can_edit and nova_evidence_private.eligibility_leader(actor) then restrictions:=nova_evidence_private.train_restrictions((statement_timestamp() at time zone 'Etc/GMT+2')::date);end if;$a$);
 execute replace(src,anchor,$a$'holdOver',nova_evidence_private.train_hold_over(least(today,w+6,date '2026-12-27')),
  'awardBans',coalesce(restrictions->'awardBans','[]'::jsonb),
  'rotationPenalties',coalesce(restrictions->'rotationPenalties','[]'::jsonb)$a$);
end $patch$;
commit;
