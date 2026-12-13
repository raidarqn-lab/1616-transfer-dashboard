begin;
select pg_advisory_xact_lock(1616,226);
-- Server-local day and time, taken from a completed NvSP alliance report.
-- No schedule or roster entry can create a result by itself.
create table if not exists nova_evidence_private.siege_events (
 day date primary key, server_time time not null, stronghold smallint not null check(stronghold>0),
 waves integer not null check(waves>=0), source_sha256 text not null unique check(source_sha256 ~ '^[0-9a-f]{64}$'),
 recorded_at timestamptz not null default now()
);
create table if not exists nova_evidence_private.siege_results (
 day date references nova_evidence_private.siege_events(day), player_key text not null,
 place smallint not null check(place>0), wave smallint not null check(wave between 0 and 20),
 power bigint not null check(power>=0), label text not null, source_second numeric not null check(source_second>=0),
 primary key(day,player_key), unique(day,place)
);
create index if not exists siege_results_player on nova_evidence_private.siege_results(player_key,day desc);
alter table nova_evidence_private.siege_events enable row level security;
alter table nova_evidence_private.siege_results enable row level security;
revoke all on nova_evidence_private.siege_events,nova_evidence_private.siege_results from public,anon,authenticated;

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
      case when v<7200000 then 0
      when mode='win' and cfg @> '{"progressiveWin":1}' then 20*least(1,(v-7200000)/14400000)
      when mode='win' then 20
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
 ), siege as materialized (
  select z.player_key k,z.day d,z.wave,row_number() over(partition by z.player_key order by z.day desc) seq
  from nova_evidence_private.siege_results z where z.day<=today
   and not exists(select from away a where a.k=z.player_key and z.day between a.d1 and a.d2)
 ), siege_credit as (
  select k,avg((wave=20)::int) filter(where seq<=8) recent,avg((wave=20)::int) lifetime
  from siege group by k
 ), automatic as (
  select k,d,'siege-miss' category,wave::numeric v from siege
   where wave<20 and cfg ? 'siegeMiss' and (k=history_for or board)
  union all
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
  select k,d,'siege-'||d::text id,(cfg->>'siegeMiss')::numeric cost,'siege-miss' category
  from siege where wave<20 and cfg ? 'siegeMiss'
  union all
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
 ), rated as (
  -- Two neutral 13s already smooth measured performance. Use that same
  -- midpoint without inventing an event or qualifying an inactive player.
  select k,recent,vs,strategy,donations,
    coalesce(storm,case when cfg @> '{"neutralStorm":1}' then 13 end) storm,
    case when storm is null and cfg @> '{"neutralStorm":1}' then true end storm_baseline
  from components
 ), service as (
  select player_key k,min(started) since,sum(least(coalesce(ended,today),today)-started) days
  from nova_evidence_private.avr_service where started<=today group by player_key
 ), weighted_parts as (
  select c.k,c.recent,c.storm_baseline,c.vs*(cfg->>'vs')::numeric/40 vs,
    c.strategy*(cfg->>'strategy')::numeric/20 strategy,
    c.donations*(cfg->>'donations')::numeric/15 donations,
    c.storm*(cfg->>'storm')::numeric/22 storm,a.weeks,m.volunteer,s.since,coalesce(s.days,0) days,
    (cfg->>'loyalty')::numeric*least(1,coalesce(s.days,0)::numeric/(7*(cfg->>'loyaltyWeeks')::numeric)) loyalty,
    (cfg->>'siegePass')::numeric * case when c.recent then z.recent else z.lifetime end siege_bonus,
    coalesce(penalty,0) penalty,coalesce(case when c.recent then bn.recent else bn.lifetime end,0) bonus,
    ((cfg->>'vs')::numeric*(vs is not null)::int+(cfg->>'strategy')::numeric*(strategy is not null)::int+(cfg->>'donations')::numeric*(donations is not null)::int+(cfg->>'storm')::numeric*(storm is not null)::int) available
  from rated c join members m on m.key=c.k join activity a on a.k=c.k
  left join siege_credit z on z.k=c.k
  left join service s on s.k=c.k left join deductions dx on dx.k=c.k left join bonuses bn on bn.k=c.k
  where coalesce(vs,donations,storm) is not null
 ), totals as (
  select *,round(greatest(0,least(100,
    (coalesce(vs,0)+coalesce(strategy,0)+coalesce(donations,0)+coalesce(storm,0))*97/available
    +loyalty+volunteer-penalty+bonus+coalesce(siege_bonus,0))),1) value,
    jsonb_strip_nulls(jsonb_build_object('vs',round(vs*97/available,2),'strategy',round(strategy*97/available,2),
     'donations',round(donations*97/available,2),'storm',round(storm*97/available,2),'stormBaseline',storm_baseline,
     'siege',round(siege_bonus,2),'loyalty',round(loyalty,2),'volunteer',volunteer,'meteorite',round(bonus,2),'penalties',-round(penalty,2))) parts
  from weighted_parts
 ), events as (
  select k,d,metric category,v from scores
  union all select k,d,mode,null from games
  union all select k,event_day,'meteorite',place from finishes
  union all select k,d,'siege',wave from siege
  union all select k,d,category,null from ledger where category<>'siege-miss'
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
 -- Read only the selected report, behind the same leadership gate as AVR.
 if op='avr-policy' and args->>'report'='siege' then
  return jsonb_build_object('allowed',true,'dates',
   (select coalesce(jsonb_agg(day order by day desc),'[]') from nova_evidence_private.siege_events where day<=today),
   'event',(select jsonb_build_object('day',e.day,'time',to_char(e.server_time,'HH24:MI'),
    'stronghold',e.stronghold,'waves',e.waves,'rows',
    (select coalesce(jsonb_agg(jsonb_build_object('key',r.player_key,'name',r.label,'rank',r.place,
      'wave',r.wave,'power',r.power,'excused',exists(select from nova_evidence_private.member_absences a
       where a.player_key=r.player_key and not a.cancelled and r.day between a.start_date and a.end_date))
       order by r.place),'[]') from nova_evidence_private.siege_results r where r.day=e.day))
    from nova_evidence_private.siege_events e where e.day<=today
     and (args->>'day' is null or e.day::text=args->>'day') order by e.day desc limit 1));
 end if;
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
 -- Older open tabs cannot show rule changes in the approval summary.
 if op is distinct from 'avr-policy' and args->>'scoringRules' is distinct from '3' then
  return '{"conflict":true}'::jsonb;
 end if;
 if op in ('avr-preview','avr-propose') then
  if args->>'restore' is not null then
   if not owner then return '{"allowed":false}'::jsonb;end if;
   src:=(args->>'restore')::int;
   select settings into cfg from nova_evidence_private.avr_policy where version=src and version<live.version;
  end if;
  if jsonb_typeof(cfg) is distinct from 'object' then return '{"invalid":true}'::jsonb;end if;
  -- Optional weights default to disabled on old versions and restores.
  if exists(select from jsonb_each(cfg) where key in ('siegePass','siegeMiss')
    and (jsonb_typeof(value)<>'number' or value::text !~ '^([1-9]|1[0-9]|20)$')) then
   return '{"invalid":true}'::jsonb;
  end if;
  -- Rule switches are optional. An enabled switch is exactly the number 1.
  if exists(select from jsonb_each(cfg) where key in ('progressiveWin','neutralStorm') and value<>'1'::jsonb)
   or exists(select from jsonb_object_keys(live.settings - 'progressiveWin' - 'neutralStorm' - 'siegePass' - 'siegeMiss') k where not cfg ? k)
   or exists(
    select from jsonb_each(cfg - 'progressiveWin' - 'neutralStorm' - 'siegePass' - 'siegeMiss') where not live.settings ? key or jsonb_typeof(value)<>'number'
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
 return jsonb_build_object('allowed',true,'owner',owner,'scoringRules',3,'version',live.version,'settings',live.settings,'history',result);
end $$;
revoke all on function nova_evidence_private.avr_settings(jsonb) from public,anon,authenticated;



-- A one-time suggestion only. Never publish on deployment or resubmit on replay.
insert into nova_evidence_private.avr_policy(base,settings,proposed_by,proposer)
 select version,settings || '{"siegePass":1,"siegeMiss":1}'::jsonb,'system:zombie-siege','Nova'
 from nova_evidence_private.avr_policy where version is not null
 and not (settings ?| array['siegePass','siegeMiss'])
 and not exists(select from nova_evidence_private.avr_policy where proposed_by='system:zombie-siege')
 and version=(select max(version) from nova_evidence_private.avr_policy);
commit;
