begin;
-- Version 1 is the unchanged formula. Bind approval to the original portal
-- owner, not to a forwarded client role or a future additional administrator.
create table if not exists nova_evidence_private.avr_policy (
 id uuid primary key default gen_random_uuid(),
 version integer unique check(version>0), base integer not null,
 restored_from integer, settings jsonb not null,
 proposed_by text not null, proposer text not null, created_at timestamptz not null default now(),
 decided_by text, reviewer text, decided_at timestamptz,
 check (version is null or (version=base+1 and decided_at is not null))
);
alter table nova_evidence_private.avr_policy enable row level security;
revoke all on nova_evidence_private.avr_policy from public,anon,authenticated;
do $seed$
declare owner_email text; label text;
begin
 if exists(select from nova_evidence_private.avr_policy where version=1) then return;end if;
 select email into strict owner_email from nova_evidence_private.hub_staff where role='master' and status='active';
 label:=nova_evidence_private.avr_author(owner_email);
 insert into nova_evidence_private.avr_policy(version,base,settings,proposed_by,proposer,decided_by,reviewer,decided_at)
 values(1,0,'{"recent":65,"vs":40,"strategy":20,"donations":15,"storm":22,"loyalty":3,"volunteer":2,"meteorite":3,"cap":10,"signup":1,"absent":5,"withdrawn":2,"shield":3,"position":1,"abandon":5,"orders":8,"dm":2,"announcement":2,"marker":2,"loss":2,"nap":2,"event":2,"gap":2,"relocation":2,"squad":75,"stormEvents":6,"loyaltyWeeks":26,"repeat":25}',owner_email,label,owner_email,label,now());
end $seed$;

create or replace function nova_evidence_private.avr_active() returns jsonb
language sql stable security invoker set search_path='' as $$
 select settings from nova_evidence_private.avr_policy where version is not null order by version desc limit 1
$$;
revoke all on function nova_evidence_private.avr_active() from public,anon,authenticated;

-- Live and draft calculations share the same query. The 97-point pool
-- normalizes relative weights over recorded components only.
CREATE OR REPLACE FUNCTION nova_evidence_private.avr_compute(today date, history_for text, board boolean, cfg jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 with members as materialized (
  select key, nullif(payload->>'sourceUid','') uid,
    case when today>=date '2026-12-12' and (payload->>'allianceRank' in ('R4','R5')
      or nova_evidence_private.has_r3_plus(key,payload->>'allianceRank')) then (cfg->>'volunteer')::numeric else 0 end volunteer
  from transfer_private.portal_records where kind='players' and nova_evidence_private.is_current_nvsp(payload)
 ), away as (
  select player_key k,start_date d1,end_date d2 from nova_evidence_private.member_absences where not cancelled
 ), scores as (
  -- Legacy approved donation imports have a null server. Require the exact player key and alliance.
  select distinct on(s.player_key,s.metric,s.period_start) s.player_key k,s.metric,s.period_start d,
    date_trunc('week',s.period_start)::date wk,s.score::numeric v
  from nova_evidence_private.published_scores s
  join nova_evidence_private.batches b on b.id=s.batch_id
  join members m on m.key=s.player_key
  where (b.state='approved' or (b.state='pending_review' and b.notes->>'autoScoreSync'='1'))
    and lower(s.alliance)='nvsp' and (s.server='1616' or s.server is null)
    and s.period_start between date '2026-12-07' and today and s.score is not null
    and ((s.metric='vs' and s.period_type='day' and extract(isodow from s.period_start)<=6)
      or (s.metric='donations' and s.period_type='week' and extract(isodow from s.period_start)=1))
    and not exists (select from away a where a.k=m.key and a.d1<=s.period_start+
      case when s.metric='vs' then 0 else 6 end and a.d2>=s.period_start)
  order by s.player_key,s.metric,s.period_start,s.published_at desc,s.id desc
 ), weeks as (
  select k,wk,metric,count(*) n,min(d) first_day,
    avg(case when metric='vs' then 40*(v>=7200000)::int
      else 13.5*least(v/38500,1)+1.5*greatest(0,least((v-38500)/19250,1)) end) pts,
    avg(case when metric='vs' and mode in ('hold','win') then
      case when v<7200000 then 0 when mode='win' then 20
      else 20*greatest(0,least((12000000-v)/4500000,1)) end end) strategy
  from scores left join nova_evidence_private.duel_week_strategy on week=wk group by k,wk,metric
 ), weighted as (
  select *, (array[25,20,16,13,10,7,5,4])[row_number() over(partition by k,metric order by wk desc)]
     *case when metric='vs' then n::numeric/6 else 1 end weight from weeks
 ), workspace as materialized (
  select players,events from nova_evidence_private.pvp_workspace where alliance='NvSP'
 ), players as materialized (
  select id,p,case when jsonb_typeof(p->'heroPower')='number' then (p->>'heroPower')::numeric end hp
  from workspace,jsonb_each(players) t(id,p)
 ), identities as (
  select m.key k,coalesce(exact.id,alt.id) uid from members m
  left join players exact on exact.id=m.uid
  left join lateral (select min(id) id from players where p->'altUids' ? m.uid having count(*)=1) alt on exact.id is null
 ), slots as (
  select id,e,e->>'mode' mode,(e->>'date')::date d,team,
   count(*) over(partition by e->>'mode',e->>'date',team,e->'times'->>team) copies
  from workspace,jsonb_each(events) t(id,e),
   jsonb_array_elements_text(coalesce(nullif(e->'teamIds','null'),'["A","B"]')) x(team)
  where e->>'status'='done' and e->>'mode' in ('canyon','desert')
    and e->>'date'<=today::text and (e->'excluded') is distinct from 'true'::jsonb
 ), valid as materialized (
  select * from slots where id not in (select id from slots where copies>1)
 ), results as materialized (
  select v.id,v.mode,v.d,v.team,p.id uid,coalesce(s.hero,p.hp) hp,s.s1,x.score::numeric score
  from valid v cross join lateral jsonb_each(v.e->'scores'->v.team) x(uid,score)
  join players p on p.id=x.uid
  left join nova_evidence_private.avr_storm_roster s on s.event_id=v.id and s.uid=p.id and s.day=v.d and s.mode=v.mode
  where jsonb_typeof(x.score)='number' and not coalesce(v.e->'noShows' ? p.id,false)
    and coalesce(v.e->'absences'->p.id->>'kind','') not in ('noShow','withdrew')
 ), performance as (
  -- Compare against other scored players in the same team. Ties split credit.
  select i.k,r.d,r.mode,r.id,4+14*coalesce(avg(b.credit) filter(where b.near<=8 and b.hp>0 and r.hp>0),0.5)
   +4*coalesce(avg(b.credit),0.5) pts
  from results r join identities i using(uid)
  left join lateral (
   select o.hp,case when r.score>o.score then 1 when r.score=o.score then 0.5 else 0 end credit,
    row_number() over(order by (o.hp>0) desc nulls last,
    case when r.s1>0 and o.s1>0 and r.hp>0 then
     (cfg->>'squad')::numeric/100*abs(o.s1-r.s1)/r.s1+(100-(cfg->>'squad')::numeric)/100*abs(o.hp-r.hp)/r.hp
    else abs(o.hp-r.hp)/nullif(r.hp,0) end,o.uid) near
   from results o where o.id=r.id and o.team=r.team and o.uid<>r.uid
  ) b on true
  where not exists(select from away a where a.k=i.k and r.d between a.d1 and a.d2)
  group by i.k,r.d,r.mode,r.id
 ), games as (
  select *,row_number() over(partition by k,mode order by d desc,id) seq from performance
 ), cards as (
  select i.k,v.d,v.id,v.mode,case when v.e->'noShows' ? i.uid or v.e->'absences'->i.uid->>'kind'='noShow'
    then 5 else 2 end cost
  from (select distinct on(id) id,e,d,mode from valid order by id) v cross join identities i
  where (v.e->'noShows' ? i.uid or v.e->'absences'->i.uid->>'kind' in ('noShow','withdrew'))
    and not exists(select from away a where a.k=i.k and v.d between a.d1 and a.d2)
 ), missed as (
  select m.* from nova_evidence_private.avr_missed_signups(today) m
  where not exists(select from away a where a.k=m.k and m.d between a.d1 and a.d2)
    and not exists(select from cards c where c.k=m.k and c.d=m.d and c.mode=m.mode)
    and not exists(select from games g where g.k=m.k and g.d=m.d and g.mode=m.mode)
    and not exists(select from slots s where s.d=m.d and s.mode=m.mode and s.copies>1)
 ), automatic as (
  select k,d,mode||'-signup' category,null::numeric v from missed where (k=history_for or board)
  union all
  -- Reuse the exact filters used by the rating. Shortfalls are recorded here
  -- for explanation only. They already reduce the VS and donation components.
  select k,d,case when metric='vs' then 'vs' else 'donations' end category,v
   from scores where (k=history_for or board) and ((metric='vs' and v<7200000) or (metric='donations' and v<38500))
  union all
  select k,d,mode||case when cost=5 then '-absent' else '-withdrawn' end,null::numeric
   from cards where (k=history_for or board)
 ), ledger as (
  select k,d,mode||d::text id,(cfg->>'signup')::numeric cost,mode||'-signup' category from missed
  union all
  select k,d,id,(cfg->>(case when cost=5 then 'absent' else 'withdrawn' end))::numeric,'storm-'||cost category from cards
  union all
  select player_key,day,id::text,(cfg->>category)::numeric,category
  from nova_evidence_private.avr_incidents where reversed_at is null and day<=today
 ), incidents as (
  select k,category,cost,today-d age,row_number() over(partition by k,category order by d,id)-1 prior_count from ledger
 ), deductions as (
  select k,least((cfg->>'cap')::numeric,sum(cost*least(2.5,1+(cfg->>'repeat')::numeric/100*prior_count)*
    case when category in ('storm-5','storm-2','desert-signup','canyon-signup')
      then nova_evidence_private.storm_weight(age)
      when age<30 then 1-0.4*age/30 when age<90 then 0.6-0.3*(age-30)/60
      when age<180 then 0.3-0.15*(age-90)/90 when age<365 then 0.15-0.1*(age-180)/185 else 0.05 end)) penalty
  from incidents group by k
 ), finishes as (
  select player_key k,event_day,min(place) place,(3-2.5*(min(place)-1)/99)*(cfg->>'meteorite')::numeric/3 bonus,
    row_number() over(partition by player_key order by event_day desc) seq
  from nova_evidence_private.meteorite_results
  where board='player' and tag='NvSP' and server='1616' and player_key is not null and event_day<=today and place<=100
  group by player_key,event_day
 ), bonuses as (
  select k,avg(bonus) lifetime,sum(bonus*w)/sum(w) recent from finishes
   cross join lateral (select (array[5,3,2])[seq] w) t group by k
 ), activity as (
  select k,count(distinct date_trunc('week',d)) weeks from (
   select k,first_day d from weeks union all select k,d from games
  ) dates group by k
 ), periods as (
  select key k,recent from members cross join (values(true),(false)) t(recent)
 ), components as (
  select p.k,p.recent,vs.points vs,vs.plan strategy,dn.points donations,
    (select (sum(pts)+26)/(count(*)+2) from games g where g.k=p.k and (not p.recent or seq<=(cfg->>'stormEvents')::int)) storm
  from periods p left join lateral (
   select sum(pts*w)/nullif(sum(w),0) points,sum(strategy*w)/nullif(sum(w) filter(where strategy is not null),0) plan
   from weighted cross join lateral (select case when p.recent then weight else n end w) wt
   where k=p.k and metric='vs'
  ) vs on true left join lateral (
   select case when p.recent then sum(pts*weight)/nullif(sum(weight),0) else avg(pts) end points
   from weighted where k=p.k and metric='donations'
  ) dn on true
 ), service as (
  select player_key k,min(started) since,sum(least(coalesce(ended,today),today)-started) days
  from nova_evidence_private.avr_service where started<=today group by player_key
 ), weighted_parts as (
  select c.k,c.recent,c.vs*(cfg->>'vs')::numeric/40 vs,
    c.strategy*(cfg->>'strategy')::numeric/20 strategy,
    c.donations*(cfg->>'donations')::numeric/15 donations,
    c.storm*(cfg->>'storm')::numeric/22 storm,a.weeks,m.volunteer,s.since,coalesce(s.days,0) days,
    (cfg->>'loyalty')::numeric*least(1,coalesce(s.days,0)::numeric/(7*(cfg->>'loyaltyWeeks')::numeric)) loyalty,
    coalesce(penalty,0) penalty,coalesce(case when c.recent then bn.recent else bn.lifetime end,0) bonus,
    ((cfg->>'vs')::numeric*(vs is not null)::int+(cfg->>'strategy')::numeric*(strategy is not null)::int+(cfg->>'donations')::numeric*(donations is not null)::int+(cfg->>'storm')::numeric*(storm is not null)::int) available
  from components c join members m on m.key=c.k join activity a on a.k=c.k
  left join service s on s.k=c.k left join deductions dx on dx.k=c.k left join bonuses bn on bn.k=c.k
  where coalesce(vs,donations,storm) is not null
 ), totals as (
  select *,round(greatest(0,least(100,
    (coalesce(vs,0)+coalesce(strategy,0)+coalesce(donations,0)+coalesce(storm,0))*97/available
    +loyalty+volunteer-penalty+bonus)),1) value,
    jsonb_strip_nulls(jsonb_build_object('vs',round(vs*97/available,2),'strategy',round(strategy*97/available,2),
     'donations',round(donations*97/available,2),'storm',round(storm*97/available,2),
     'loyalty',round(loyalty,2),'volunteer',volunteer,'meteorite',round(bonus,2),'penalties',-round(penalty,2))) parts
  from weighted_parts
 ), events as (
  select k,d,metric category,v from scores
  union all select k,d,mode,null from games
  union all select k,event_day,'meteorite',place from finishes
  union all select k,d,category,null from ledger
 ), log as (
  select k,jsonb_agg(jsonb_build_array(d,category,v) order by d desc,category) entries from events
  where d>=date_trunc('week',today)::date group by k
 )
 select case when board or history_for is not null then (
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('day',d,'category',category,'value',v,'automatic',true,'playerKey',case when board then k end))
   order by d desc,category),'[]') from automatic where not board or (d between today-27 and today and k in (select key from members))
 ) else (select coalesce(jsonb_object_agg(r.k,
   jsonb_build_object('overall',round((r.value*(cfg->>'recent')::numeric+l.value*(100-(cfg->>'recent')::numeric))/100,1),'recent',r.value,'lifetime',l.value,'weeks',r.weeks,'deduction',round(r.penalty,2),'meteorite',round(r.bonus,2),
    'parts',jsonb_build_object('recent',r.parts,'lifetime',l.parts),'loyaltyStart',r.since,'loyaltyDays',r.days,
    'entries',coalesce(log.entries,'[]'::jsonb))),'{}')
 from totals r join totals l using(k) left join log using(k) where r.recent and not l.recent) end;
$function$;
revoke all on function nova_evidence_private.avr_compute(date,text,boolean,jsonb) from public,anon,authenticated;
-- Refuse deployment if version 1 would move anyone or alter their breakdown.
do $parity$
declare d date:=(now() at time zone 'Etc/GMT+2')::date;
begin
 if nova_evidence_private.calculate_avr(d) is distinct from
    nova_evidence_private.avr_compute(d,null,false,nova_evidence_private.avr_active()) then
   raise exception 'Rating parity check failed';
 end if;
end $parity$;
create or replace function nova_evidence_private.avr_result(today date,history_for text,board boolean) returns jsonb
language sql stable security invoker set search_path='' as $$
 select nova_evidence_private.avr_compute(today,history_for,board,nova_evidence_private.avr_active())
$$;

CREATE OR REPLACE FUNCTION nova_evidence_private.roster_avr(actor text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
 today date := (now() at time zone 'Etc/GMT+2')::date;
 previous jsonb;
begin
 if not nova_evidence_private.avr_leader(actor) then return '{"allowed":false}'::jsonb; end if;
 select ratings into previous from nova_evidence_private.avr_weekly
 where week>date '2026-12-07' and week=date_trunc('week',today)::date;
 return jsonb_build_object('allowed',true,'recentWeight',nova_evidence_private.avr_active()->'recent','ratings',(
   select coalesce(jsonb_object_agg(k,(r-'parts'-'entries'-'loyaltyStart'-'loyaltyDays') || jsonb_build_object('previous',previous->k->'overall')),'{}')
   from jsonb_each(nova_evidence_private.calculate_avr(today)) t(k,r)
 ));
end $function$;

create or replace function nova_evidence_private.avr_settings(args jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
 actor text:=lower(args->>'staffEmail');
 op text:=args->>'operation';
 owner boolean;
 live nova_evidence_private.avr_policy%rowtype;
 selected nova_evidence_private.avr_policy%rowtype;
 cfg jsonb:=args->'settings';
 src integer;
 result jsonb;
 today date:=(now() at time zone 'Etc/GMT+2')::date;
begin
 if not nova_evidence_private.avr_leader(actor) then return '{"allowed":false}'::jsonb; end if;
 select exists(select from nova_evidence_private.avr_policy p
   join nova_evidence_private.hub_staff h on h.email=p.decided_by
   where p.version=1 and h.email=actor and h.role='master' and h.status='active') into owner;
 if op in ('avr-approve','avr-reject') and not owner then return '{"allowed":false}'::jsonb;end if;
 -- Serialize decisions before reading the base. A competing approval makes
 -- every proposal for the superseded base ineligible, including retries.
 if op in ('avr-propose','avr-approve','avr-reject') then
  perform pg_advisory_xact_lock(1616,226);
 end if;
 select * into strict live from nova_evidence_private.avr_policy where version is not null order by version desc limit 1;
 if op is distinct from 'avr-policy' and (args->>'base')::integer is distinct from live.version then
  return '{"conflict":true}'::jsonb;
 end if;
 if op in ('avr-preview','avr-propose') then
  if args->>'restore' is not null then
   if not owner then return '{"allowed":false}'::jsonb;end if;
   src:=(args->>'restore')::int;
   select settings into cfg from nova_evidence_private.avr_policy where version=src and version<live.version;
  end if;
  if jsonb_typeof(cfg) is distinct from 'object' then return '{"invalid":true}'::jsonb;end if;
  if exists(select from jsonb_object_keys(live.settings) k where not cfg ? k) or exists(
    select from jsonb_each(cfg) where not live.settings ? key or jsonb_typeof(value)<>'number'
    or (value::text)::numeric<>trunc((value::text)::numeric)
    or (value::text)::numeric not between
     (case when key in ('vs','strategy','donations','storm','loyaltyWeeks','stormEvents') then 1 else 0 end)
     and (case when key in ('recent','squad','repeat','vs','strategy','donations','storm') then 100
       when key='loyaltyWeeks' then 104 when key='stormEvents' then 52 when key='cap' then 50 else 20 end)
  ) then return '{"invalid":true}'::jsonb;end if;
  if op='avr-preview' then
   -- Both sets of ranks use the same data snapshot. Return no private activity.
   with scores as (
    select x.key, x.value->'recent' recent,x.value->'lifetime' lifetime,
      (x.value->>'overall')::numeric before_score,(y.value->>'overall')::numeric after_score,
      y.value->'recent' next_recent,y.value->'lifetime' next_lifetime,
      p.payload->>'name' player
    from jsonb_each(nova_evidence_private.avr_compute(today,null,false,live.settings)) x
    join jsonb_each(nova_evidence_private.avr_compute(today,null,false,cfg)) y using(key)
    join transfer_private.portal_records p on p.kind='players' and p.key=x.key
   ), ranks as (
    select *,rank() over(order by before_score desc) before_place,rank() over(order by after_score desc) after_place from scores
   )
   select coalesce(jsonb_agg(jsonb_build_object('name',player,'before',before_score,'after',after_score,
     'rank',before_place,'nextRank',after_place,'recent',recent,'nextRecent',next_recent,
     'lifetime',lifetime,'nextLifetime',next_lifetime)
     order by abs(after_place-before_place) desc,abs(after_score-before_score) desc,after_place,player),'[]')
    into result from ranks;
   return jsonb_build_object('allowed',true,'preview',result,'settings',cfg,'base',live.version);
  end if;
  if cfg=live.settings then return '{"invalid":true}'::jsonb;end if;
  if not exists(select from nova_evidence_private.avr_policy where base=live.version and settings=cfg
    and proposed_by=actor and decided_at is null and restored_from is not distinct from src) then
   insert into nova_evidence_private.avr_policy(base,settings,proposed_by,proposer,restored_from)
    values(live.version,cfg,actor,nova_evidence_private.avr_author(actor),src);
  end if;
 elsif op in ('avr-approve','avr-reject') then
  select * into selected from nova_evidence_private.avr_policy
    where id=(args->>'id')::uuid and base=live.version and decided_at is null for update;
  if not found or selected.settings is distinct from cfg then return '{"conflict":true}'::jsonb;end if;
  update nova_evidence_private.avr_policy set decided_by=actor,decided_at=now(),reviewer=nova_evidence_private.avr_author(actor),
    version=case when op='avr-approve' then live.version+1 end
    where id=selected.id returning * into selected;
  if op='avr-approve' then live:=selected;end if;
 elsif op is distinct from 'avr-policy' then return '{"allowed":false}'::jsonb;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'version',version,'base',base,'settings',settings,
   'proposer',proposer,'created',created_at,'reviewer',reviewer,'decided',decided_at,'restore',restored_from)
   order by coalesce(decided_at,created_at) desc,version desc),'[]') into result
  from nova_evidence_private.avr_policy;
 return jsonb_build_object('allowed',true,'owner',owner,'version',live.version,'settings',live.settings,'history',result);
end $$;
revoke all on function nova_evidence_private.avr_settings(jsonb) from public,anon,authenticated;

do $route$
declare
 src text:=pg_get_functiondef('public.nova_matching_store(text,jsonb)'::regprocedure);
 marker text:=$start$if action='player-search' and args->>'operation'='roster-avr' then$start$;
begin
 if position('nova_evidence_private.avr_settings(' in src)>0 then return;end if;
 if position(marker in src)=0 or has_function_privilege('anon','public.nova_matching_store(text,jsonb)','execute')
   or has_function_privilege('authenticated','public.nova_matching_store(text,jsonb)','execute')
 then raise exception 'Review private matching dispatch'; end if;
 execute replace(src,marker,$body$if (action='player-search' and args->>'operation' in ('avr-policy','avr-preview'))
 or (action='save-review' and args->>'operation' in ('avr-propose','avr-approve','avr-reject')) then
  return nova_evidence_private.avr_settings(args);
 end if;
 $body$||marker);
end $route$;
commit;
