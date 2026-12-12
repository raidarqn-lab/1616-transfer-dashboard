begin;
-- Half-open membership periods measure service, independent of membership
-- metadata and old scores. The roster is authoritative, including departures.
create table if not exists nova_evidence_private.avr_service (
 player_key text not null,
 started date not null check(started>=date '2026-12-12'),
 ended date check(ended>=started),
 primary key(player_key,started)
);
create unique index if not exists avr_service_active on nova_evidence_private.avr_service(player_key) where ended is null;
alter table nova_evidence_private.avr_service enable row level security;
revoke all on nova_evidence_private.avr_service from public,anon,authenticated;

create or replace function nova_evidence_private.track_avr_service() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 day_ date:=greatest(date '2026-12-12',(now() at time zone 'Etc/GMT+2')::date);
 was_member boolean:=false;
 now_member boolean:=false;
begin
 if tg_op<>'INSERT' then was_member:=old.kind='players' and nova_evidence_private.is_current_nvsp(old.payload); end if;
 if tg_op<>'DELETE' then now_member:=new.kind='players' and nova_evidence_private.is_current_nvsp(new.payload); end if;
 if was_member and now_member and old.key=new.key then return null;end if;
 if was_member then
  update nova_evidence_private.avr_service set ended=day_ where player_key=old.key and ended is null;
 end if;
 if now_member then
  insert into nova_evidence_private.avr_service(player_key,started) values(new.key,day_)
  on conflict(player_key,started) do update set ended=null;
 end if;
 return null;
end $$;
revoke all on function nova_evidence_private.track_avr_service() from public,anon,authenticated;
create or replace trigger nvsp_avr_service after insert or update or delete on transfer_private.portal_records
 for each row execute function nova_evidence_private.track_avr_service();

-- Seed the launch roster once. Reapplying must never backdate later arrivals.
insert into nova_evidence_private.avr_service(player_key,started)
 select key,date '2026-12-12' from transfer_private.portal_records p
 where kind='players' and nova_evidence_private.is_current_nvsp(payload)
 and not exists(select from nova_evidence_private.avr_service s where s.player_key=p.key)
 on conflict do nothing;

-- Consolidate the scoring definition, retaining the December 7 cutoff, Squad 1,
-- participation and decay rules. Record the components in the same calculation
-- used by the live roster and the existing immutable Monday checkpoints.
CREATE OR REPLACE FUNCTION nova_evidence_private.calculate_avr(today date, history_for text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 with members as materialized (
  select key, nullif(payload->>'sourceUid','') uid,
    case when today>=date '2026-12-12' and (payload->>'allianceRank' in ('R4','R5')
      or nova_evidence_private.has_r3_plus(key,payload->>'allianceRank')) then 2 else 0 end volunteer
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
     0.75*abs(o.s1-r.s1)/r.s1+0.25*abs(o.hp-r.hp)/r.hp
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
  select d,mode||'-signup' category,null::numeric v from missed where k=history_for
  union all
  -- Reuse the exact filters used by the rating. Shortfalls are recorded here
  -- for explanation only. They already reduce the VS and donation components.
  select d,case when metric='vs' then 'vs' else 'donations' end category,v
   from scores where k=history_for and ((metric='vs' and v<7200000) or (metric='donations' and v<38500))
  union all
  select d,mode||case when cost=5 then '-absent' else '-withdrawn' end,null::numeric
   from cards where k=history_for
 ), ledger as (
  select k,d,mode||d::text id,1 cost,mode||'-signup' category from missed
  union all
  select k,d,id,cost,'storm-'||cost category from cards
  union all
  select player_key,day,id::text,case category when 'shield' then 3 when 'position' then 1
    when 'abandon' then 5 when 'orders' then 8 else 2 end,category
  from nova_evidence_private.avr_incidents where reversed_at is null and day<=today
 ), incidents as (
  select k,category,cost,today-d age,row_number() over(partition by k,category order by d,id)-1 prior_count from ledger
 ), deductions as (
  select k,least(10,sum(cost*least(2.5,1+0.25*prior_count)*
    case when category in ('storm-5','storm-2','desert-signup','canyon-signup')
      then nova_evidence_private.storm_weight(age)
      when age<30 then 1-0.4*age/30 when age<90 then 0.6-0.3*(age-30)/60
      when age<180 then 0.3-0.15*(age-90)/90 when age<365 then 0.15-0.1*(age-180)/185 else 0.05 end)) penalty
  from incidents group by k
 ), finishes as (
  select player_key k,event_day,min(place) place,3-2.5*(min(place)-1)/99 bonus,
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
    (select (sum(pts)+26)/(count(*)+2) from games g where g.k=p.k and (not p.recent or seq<=6)) storm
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
  select c.*,a.weeks,m.volunteer,s.since,coalesce(s.days,0) days,
    3*least(1,coalesce(s.days,0)::numeric/182) loyalty,
    coalesce(penalty,0) penalty,coalesce(case when c.recent then bn.recent else bn.lifetime end,0) bonus,
    (40*(vs is not null)::int+20*(strategy is not null)::int+15*(donations is not null)::int+22*(storm is not null)::int) available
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
 select case when history_for is not null then (
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('day',d,'category',category,'value',v,'automatic',true))
   order by d desc,category),'[]') from automatic
 ) else (select coalesce(jsonb_object_agg(r.k,
   jsonb_build_object('overall',round(r.value*0.65+l.value*0.35,1),'recent',r.value,'lifetime',l.value,'weeks',r.weeks,'deduction',round(r.penalty,2),'meteorite',round(r.bonus,2),
    'parts',jsonb_build_object('recent',r.parts,'lifetime',l.parts),'loyaltyStart',r.since,'loyaltyDays',r.days,
    'entries',coalesce(log.entries,'[]'::jsonb))),'{}')
 from totals r join totals l using(k) left join log using(k) where r.recent and not l.recent) end;
$function$;
revoke all on function nova_evidence_private.calculate_avr(date,text) from public,anon,authenticated;

-- Rank against the entire roster captured at that time. Return only the
-- requested player's record. A checkpoint dated Monday closes the prior week.
create or replace function nova_evidence_private.avr_timeline(k text,today date)
returns jsonb language sql stable security invoker set search_path='' as $$
 with snapshots as (
  select week-7 monday,week-1 through_day,ratings from nova_evidence_private.avr_weekly
   where week>=date '2026-12-14' and week<=today and ratings ? k
  union all select date_trunc('week',today)::date,today,nova_evidence_private.calculate_avr(today)
 ), ranked as (
  select monday,through_day,key,value,
    rank() over(partition by monday order by (value->>'recent')::numeric desc) recent_rank,
    rank() over(partition by monday order by (value->>'lifetime')::numeric desc) lifetime_rank
  from snapshots cross join lateral jsonb_each(ratings)
 )
 select coalesce(jsonb_agg(value||jsonb_build_object('week',monday,'through',through_day,
   'recentRank',recent_rank,'lifetimeRank',lifetime_rank) order by monday desc),'[]')
 from ranked where key=k
$$;
revoke all on function nova_evidence_private.avr_timeline(text,date) from public,anon,authenticated;

-- Use the existing server-side current-member and leader checks. Request
-- timeline data only when the private Ranking tab is opened.
do $install$
declare
 src text:=pg_get_functiondef('nova_evidence_private.avr_ledger(jsonb)'::regprocedure);
 roster text:=pg_get_functiondef('nova_evidence_private.roster_avr(text)'::regprocedure);
begin
 if strpos(src,'avr_timeline(')=0 then
  if strpos(src,$old$if args->>'operation'='avr-add' then$old$)=0 or strpos(src,'avr_leader(actor)')=0 then
   raise exception 'Review private ledger gate';end if;
  execute replace(src,$old$if args->>'operation'='avr-add' then$old$,$new$if args->>'operation'='avr-history' and args->>'includeRanking'='true' then
   return jsonb_build_object('allowed',true,'today',today,'timeline',nova_evidence_private.avr_timeline(k,today));
  end if;
  if args->>'operation'='avr-add' then$new$);
 end if;
 if strpos(roster,$old$r || jsonb_build_object('previous'$old$)>0 then
  execute replace(roster,$old$r || jsonb_build_object('previous'$old$,
    $new$(r-'parts'-'entries'-'loyaltyStart'-'loyaltyDays') || jsonb_build_object('previous'$new$);
 elsif strpos(roster,$old$r-'parts'$old$)=0 then raise exception 'Review roster projection';end if;
end $install$;
commit;
