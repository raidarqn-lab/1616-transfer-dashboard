begin;
create table if not exists nova_evidence_private.avr_weekly(
 week date primary key, ratings jsonb not null, captured_at timestamptz not null default now()
);
alter table nova_evidence_private.avr_weekly enable row level security;
revoke all on nova_evidence_private.avr_weekly from public,anon,authenticated;

-- Preserve original tags, display precision and ranks even for participants
-- without a portal identity. No inferred zero scores or automatic player creation.
create table if not exists nova_evidence_private.meteorite_results(
 event_day date not null, round_no smallint not null check(round_no in(1,2)),
 board text not null check(board in ('alliance','player')), place int not null check(place>0),
 tag text not null, label text not null, score text not null, server text, player_key text,
 primary key(event_day,round_no,board,place),
 unique(event_day,round_no,player_key),
 check((board='alliance' and server is null and player_key is null and score ~ '^[0-9]+$')
   or (board='player' and server is not null and score ~ '^[0-9]+([.][0-9]+)?[KM]?$'))
);
create index if not exists meteorite_player_history on nova_evidence_private.meteorite_results(player_key,event_day desc) where player_key is not null;
create table if not exists nova_evidence_private.avr_incidents(
 id uuid primary key default gen_random_uuid(),player_key text not null,day date not null,
 category text not null check(category in ('announcement','dm','shield','position','abandon','orders','event','loss','nap','marker','relocation','gap')),
 recorded_by text not null,created_at timestamptz not null default now(),
 reversed_by text,reversed_at timestamptz
);
create unique index if not exists avr_incident_once on nova_evidence_private.avr_incidents(player_key,day,category)
 where reversed_at is null;
alter table nova_evidence_private.meteorite_results enable row level security;
alter table nova_evidence_private.avr_incidents enable row level security;
revoke all on nova_evidence_private.meteorite_results,nova_evidence_private.avr_incidents from public,anon,authenticated;

-- One set-based calculation for both live ratings and the weekly checkpoint.
create or replace function nova_evidence_private.calculate_avr(today date, history_for text default null) returns jsonb
language sql stable security invoker set search_path='' as $$
 with members as materialized (
  select key, nullif(payload->>'sourceUid','') uid,
    case when left(payload->>'allianceJoinedAt',10) ~ '^20\d\d-\d\d-\d\d$'
      then left(payload->>'allianceJoinedAt',10)::date end joined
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
    and s.period_start<=today and s.score is not null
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
  select v.id,v.mode,v.d,v.team,p.id uid,p.hp,x.score::numeric score
  from valid v cross join lateral jsonb_each(v.e->'scores'->v.team) x(uid,score)
  join players p on p.id=x.uid
  where jsonb_typeof(x.score)='number' and not coalesce(v.e->'noShows' ? p.id,false)
    and coalesce(v.e->'absences'->p.id->>'kind','') not in ('noShow','withdrew')
 ), performance as (
  -- Compare against other scored players in the same team. Ties split credit.
  select i.k,r.d,r.mode,r.id,4+14*coalesce(avg(b.credit) filter(where b.near<=8 and b.hp>0 and r.hp>0),0.5)
   +4*coalesce(avg(b.credit),0.5) pts
  from results r join identities i using(uid)
  left join lateral (
   select o.hp,case when r.score>o.score then 1 when r.score=o.score then 0.5 else 0 end credit,
    row_number() over(order by (o.hp>0) desc nulls last,abs(o.hp-r.hp),o.uid) near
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
 ), automatic as (
  -- Reuse the exact filters used by the rating. Shortfalls are recorded here
  -- for explanation only. They already reduce the VS and donation components.
  select d,case when metric='vs' then 'vs' else 'donations' end category,v
   from scores where k=history_for and ((metric='vs' and v<7200000) or (metric='donations' and v<38500))
  union all
  select d,mode||case when cost=5 then '-absent' else '-withdrawn' end,null::numeric
   from cards where k=history_for
 ), ledger as (
  select k,d,id,cost,'storm-'||cost category from cards
  union all
  select player_key,day,id::text,case category when 'shield' then 3 when 'position' then 1
    when 'abandon' then 5 when 'orders' then 8 else 2 end,category
  from nova_evidence_private.avr_incidents where reversed_at is null and day<=today
 ), incidents as (
  select k,cost,today-d age,row_number() over(partition by k,category order by d,id)-1 prior_count from ledger
 ), deductions as (
  select k,least(10,sum(cost*least(2.5,1+0.25*prior_count)*
    case when age<30 then 1-0.4*age/30 when age<90 then 0.6-0.3*(age-30)/60
      when age<180 then 0.3-0.15*(age-90)/90 when age<365 then 0.15-0.1*(age-180)/185 else 0.05 end)) penalty
  from incidents group by k
 ), finishes as (
  select player_key k,event_day,3-2.5*(min(place)-1)/99 bonus,
    row_number() over(partition by player_key order by event_day desc) seq
  from nova_evidence_private.meteorite_results
  where board='player' and tag='NvSP' and server='1616' and player_key is not null and event_day<=today and place<=100
  group by player_key,event_day
 ), bonuses as (
  select k,avg(bonus) lifetime,sum(bonus*w)/sum(w) recent from finishes
   cross join lateral (select (array[5,3,2])[seq] w) t group by k
 ), activity as (
  select k,min(d) first_day,count(distinct date_trunc('week',d)) weeks from (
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
 ), totals as (
  select c.k,c.recent,a.weeks,coalesce(penalty,0) penalty,
   coalesce(case when c.recent then bn.recent else bn.lifetime end,0) bonus,
   round(greatest(0,least(100,
    (coalesce(vs,0)+coalesce(strategy,0)+coalesce(donations,0)+coalesce(storm,0))*97/
    (40*(vs is not null)::int+20*(strategy is not null)::int+15*(donations is not null)::int+22*(storm is not null)::int)
    +3*least(1,greatest(0,(today-coalesce(m.joined,a.first_day))::numeric/182))-coalesce(penalty,0)
    +coalesce(case when c.recent then bn.recent else bn.lifetime end,0))),1) value
  from components c join members m on m.key=c.k join activity a on a.k=c.k left join deductions dx on dx.k=c.k left join bonuses bn on bn.k=c.k
  where coalesce(vs,donations,storm) is not null
 )
 select case when history_for is not null then (
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('day',d,'category',category,'value',v,'automatic',true))
   order by d desc,category),'[]') from automatic
 ) else (select coalesce(jsonb_object_agg(r.k,
   jsonb_build_object('overall',round(r.value*0.65+l.value*0.35,1),'recent',r.value,'lifetime',l.value,'weeks',r.weeks,'deduction',round(r.penalty,2),'meteorite',round(r.bonus,2))),'{}')
 from totals r join totals l using(k) where r.recent and not l.recent) end;
$$;
revoke all on function nova_evidence_private.calculate_avr(date,text) from public,anon,authenticated;

-- Monday midnight game time. Keep the closing value immutable even if scores
-- are corrected afterwards. Seed the first comparison from dated history.
create or replace function nova_evidence_private.capture_avr() returns void
language sql volatile security invoker set search_path='' as $$
 insert into nova_evidence_private.avr_weekly(week,ratings)
 select monday,nova_evidence_private.calculate_avr(monday-1)
 from (select date_trunc('week',now() at time zone 'Etc/GMT+2')::date monday) t
 on conflict (week) do nothing;
$$;
revoke all on function nova_evidence_private.capture_avr() from public,anon,authenticated;
select nova_evidence_private.capture_avr();
select cron.schedule('nvsp-weekly-roster-avr','0 2 * * 1','select nova_evidence_private.capture_avr()');

create or replace function nova_evidence_private.avr_leader(actor text) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists (
  select 1 from nova_evidence_private.hub_staff h
  join nova_evidence_private.admin_identities i using(email)
  join transfer_private.portal_records p on p.kind='players' and p.key=i.player_key
  where h.email=lower(actor) and h.status='active'
    and (h.role='master' or (h.role='r4' and h.alliances ? 'NvSP'))
    and nova_evidence_private.is_current_nvsp(p.payload)
    and p.payload->>'allianceRank' in ('R4','R5')
 );
$$;
revoke all on function nova_evidence_private.avr_leader(text) from public,anon,authenticated;

-- Only the authenticated staff route supplies staffEmail. Return no source records.
create or replace function nova_evidence_private.roster_avr(actor text) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare
 today date := (now() at time zone 'Etc/GMT+2')::date;
 previous jsonb;
begin
 if not nova_evidence_private.avr_leader(actor) then return '{"allowed":false}'::jsonb; end if;
 select ratings into previous from nova_evidence_private.avr_weekly
 where week=date_trunc('week',today)::date;
 return jsonb_build_object('allowed',true,'ratings',(
   select coalesce(jsonb_object_agg(k,r || jsonb_build_object('previous',previous->k->'overall')),'{}')
   from jsonb_each(nova_evidence_private.calculate_avr(today)) t(k,r)
 ));
end $$;
revoke all on function nova_evidence_private.roster_avr(text) from public,anon,authenticated;

create or replace function nova_evidence_private.avr_ledger(args jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
 actor text:=lower(args->>'staffEmail');
 k text:=args->>'playerKey';
 today date:=(now() at time zone 'Etc/GMT+2')::date;
 d date; entries jsonb; changed boolean:=false;
begin
 if not nova_evidence_private.avr_leader(actor) or not exists(
   select from transfer_private.portal_records where kind='players' and key=k and nova_evidence_private.is_current_nvsp(payload)
 ) then return '{"allowed":false}'::jsonb;end if;
 if args->>'operation'='avr-add' then
  d:=(args->>'day')::date;
  if d is null or d>today or (args->>'category'='shield' and extract(isodow from d)<>6)
   then return '{"error":"Invalid date"}'::jsonb;end if;
  insert into nova_evidence_private.avr_incidents(player_key,day,category,recorded_by)
   values(k,d,args->>'category',actor) on conflict do nothing;
  changed:=found;
 elsif args->>'operation'='avr-undo' then
  update nova_evidence_private.avr_incidents set reversed_at=now(),reversed_by=actor
   where id=(args->>'id')::uuid and player_key=k and reversed_at is null;
  changed:=found;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'day',day,'category',category,'reversed',reversed_at is not null)
   order by day desc,created_at desc),'[]') into entries
 from nova_evidence_private.avr_incidents where player_key=k;
 return jsonb_build_object('allowed',true,'entries',entries||nova_evidence_private.calculate_avr(today,k),'today',today,'changed',changed);
end $$;
revoke all on function nova_evidence_private.avr_ledger(jsonb) from public,anon,authenticated;

create or replace function nova_evidence_private.meteorite_read(args jsonb) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare results jsonb; d date; dates jsonb; k text:=args->>'playerKey';
begin
 if not exists(select from nova_evidence_private.hub_staff h where h.email=lower(args->>'staffEmail')
   and h.status='active' and (h.role='master' or h.alliances ? 'NvSP'))
 then return '{"allowed":false}'::jsonb;end if;
 select coalesce(jsonb_agg(distinct event_day order by event_day desc),'[]') into dates
 from nova_evidence_private.meteorite_results;
 d:=coalesce((args->>'eventDay')::date,(dates->>0)::date);
 select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('date',event_day,'round',round_no,'rank',place,
  'board',board,'tag',tag,'name',label,'score',score,'server',server,'key',player_key))
  order by event_day desc,round_no,place),'[]') into results
 from nova_evidence_private.meteorite_results where
  (k is null and event_day=d) or (k is not null and player_key=k);
 return jsonb_build_object('allowed',true,'dates',dates,'results',results);
end $$;
revoke all on function nova_evidence_private.meteorite_read(jsonb) from public,anon,authenticated;

-- Preserve the service-only RPC's existing ACL and all other dispatch paths.
do $route$
declare
 src text:=pg_get_functiondef('public.nova_matching_store(text,jsonb)'::regprocedure);
 marker text:='result:=nova_evidence_private.matching_before_passport_summary(action,args);';
begin
 if strpos(src,'nova_evidence_private.roster_avr(')>0 then return;end if;
 if strpos(src,marker)=0 or has_function_privilege('anon','public.nova_matching_store(text,jsonb)','EXECUTE')
    or has_function_privilege('authenticated','public.nova_matching_store(text,jsonb)','EXECUTE')
 then raise exception 'Review matching RPC before enabling ratings';end if;
 execute replace(src,marker,$body$if action='player-search' and args->>'operation'='roster-avr' then
  return nova_evidence_private.roster_avr(args->>'staffEmail');
 elsif action='player-search' and args->>'operation'='meteorite' then
  return nova_evidence_private.meteorite_read(args);
 elsif (action='player-search' and args->>'operation'='avr-history')
    or (action='save-review' and args->>'operation' in ('avr-add','avr-undo')) then
  return nova_evidence_private.avr_ledger(args);
 end if;
 $body$||marker);
end $route$;
commit;
