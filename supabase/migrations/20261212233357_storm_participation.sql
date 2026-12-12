begin;
-- Only observe new drafts prospectively. No backfill from today's membership.
create table if not exists nova_evidence_private.avr_storm_roster (
 event_id text not null, day date not null, mode text not null,
 player_key text not null, uid text not null, eligible boolean not null default true,
 attempted boolean not null default false, s1 numeric, hero numeric,
 ban_days int not null, ban_events int, same_mode boolean not null,
 primary key(event_id,player_key), unique(event_id,uid)
);
alter table nova_evidence_private.avr_storm_roster enable row level security;
revoke all on nova_evidence_private.avr_storm_roster from public,anon,authenticated;

create or replace function nova_evidence_private.storm_attempt(e jsonb,u text)
returns boolean language sql immutable security invoker set search_path='' as $$
 select coalesce(e->'registrations' ? u or e->'out' ? u or e->'noShows' ? u
   or e->'attended' ? u or e->'absences' ? u
   or e#>'{teams,A,start}' ? u or e#>'{teams,B,start}' ? u
   or e#>'{teams,A,sub}' ? u or e#>'{teams,B,sub}' ? u
   or e#>'{scores,A}' ? u or e#>'{scores,B}' ? u,false)
$$;
revoke all on function nova_evidence_private.storm_attempt(jsonb,text) from public,anon,authenticated;

create or replace function nova_evidence_private.track_avr_storm() returns trigger
language plpgsql security invoker set search_path='' as $$
declare
 ev record; game_day date; today date:=(now() at time zone 'Etc/GMT+2')::date;
 rules jsonb:=new.settings->'fairness';
begin
 if new.alliance<>'NvSP' then return new;end if;
 for ev in select key id,value e from jsonb_each(new.events) loop
  if ev.e->>'mode' not in ('canyon','desert') or ev.e->>'date' is null
    or not pg_catalog.pg_input_is_valid(ev.e->>'date','date') then continue;end if;
  game_day:=(ev.e->>'date')::date;
  -- Only people present for the signup window can miss it. Ambiguous
  -- identities, retroactive imports and same-day drafts never create misses.
  if not (old.events ? ev.id) and ev.e->>'status'='planning' and game_day>today
     and coalesce(ev.e->>'excluded','false')<>'true' then
   insert into nova_evidence_private.avr_storm_roster
    (event_id,day,mode,player_key,uid,s1,hero,ban_days,ban_events,same_mode)
   with roster as (
    select key,payload->>'sourceUid' uid,payload#>'{memberIntake,squads,0,power}' power,
      count(*) over(partition by payload->>'sourceUid') n
    from transfer_private.portal_records where kind='players' and nova_evidence_private.is_current_nvsp(payload)
   )
   select ev.id,game_day,ev.e->>'mode',key,uid,
     case when jsonb_typeof(power)='number' then power::numeric end,
     case when jsonb_typeof(new.players->uid->'heroPower')='number' then (new.players->uid->>'heroPower')::numeric end,
     case when rules->>'banDays' ~ '^[0-9]{1,4}$' then (rules->>'banDays')::int else 14 end,
     case when rules->>'banUnit'='1' then case when rules->>'banEvents' ~ '^[0-9]{1,4}$'
       then (rules->>'banEvents')::int else 2 end end,
     coalesce(rules->>'banScope'='1',false)
   from roster where n=1 and uid<>'' and new.players->uid->>'inAlliance'='true'
    and coalesce(new.players->uid->>'demo','false')<>'true'
   on conflict do nothing;
  end if;
  -- Retain attempts even if a sign-up is later removed. Do not turn a
  -- departure during planning into a penalty after the player rejoins.
  if old.events->ev.id is distinct from ev.e or
     (new.players is distinct from old.players and ev.e->>'status'<>'done') then
   update nova_evidence_private.avr_storm_roster s
   set attempted=s.attempted or nova_evidence_private.storm_attempt(ev.e,s.uid),
       eligible=s.eligible and coalesce(new.players->s.uid->>'inAlliance'='true',false)
     and s.day=game_day and s.mode=ev.e->>'mode'
   where s.event_id=ev.id and (not s.attempted or s.eligible)
     and (not s.attempted and nova_evidence_private.storm_attempt(ev.e,s.uid)
       or new.players->s.uid->>'inAlliance' is distinct from 'true' and old.events->ev.id->>'status' is distinct from 'done'
       or s.day<>game_day or s.mode<>ev.e->>'mode');
  end if;
 end loop;
 return new;
end $$;
revoke all on function nova_evidence_private.track_avr_storm() from public,anon,authenticated;
create or replace trigger nvsp_track_avr_storm after update of events,players
 on nova_evidence_private.pvp_workspace for each row execute function nova_evidence_private.track_avr_storm();

-- Evaluate once per game day and mode, even when A and B are separate drafts.
-- A pending, conflicting or incomplete draft is insufficient evidence.
create or replace function nova_evidence_private.avr_missed_signups(as_of date)
returns table(k text,d date,mode text)
language sql stable security invoker set search_path='' as $$
 with games as materialized (
  select id,e,e->>'mode' m,e->>'date' dt from nova_evidence_private.pvp_workspace w,
   jsonb_each(w.events) ev(id,e) where w.alliance='NvSP' and coalesce(e->>'excluded','false')<>'true'
 ), complete as (
  select m,dt,count(*) n from games
  group by m,dt having bool_and(coalesce(e->>'status'='done' and
    jsonb_typeof(e->'registrations')='object' and e->'registrations'<>'{}'::jsonb and
    (e#>>'{teams,A,start,0}' is not null or e#>>'{teams,B,start,0}' is not null),false))
 ), misses as (
  select s.player_key,s.day,s.mode,s.uid,max(s.ban_days) days,max(s.ban_events) events,bool_and(s.same_mode) own
  from nova_evidence_private.avr_storm_roster s
  join games g on g.id=s.event_id and g.dt=s.day::text and g.m=s.mode
  join complete c on c.dt=g.dt and c.m=g.m
  where s.day<=as_of
  group by s.player_key,s.day,s.mode,s.uid,c.n
  having count(*)=c.n and bool_and(s.eligible and not s.attempted)
 )
 select player_key,day,misses.mode from misses
 where not exists (
  select from games b where b.dt<day::text and (not own or b.m=misses.mode)
   and b.e->>'status'='done' and (b.e->'noShows' ? uid or b.e->'absences'->uid->>'kind'='noShow'
    or b.e->'absences'->uid->>'kind'='withdrew')
   and case when events is null then b.dt>(day-days)::text
    else (select count(*) from games x where x.dt>b.dt and x.dt<day::text and (not own or x.m=b.m))<events end
 )
$$;
revoke all on function nova_evidence_private.avr_missed_signups(date) from public,anon,authenticated;

-- Keep the original scoring and access paths; only add the new incident
-- source and use recorded Squad 1 power for future peer comparisons.
do $install$
declare
 src text:=pg_get_functiondef('nova_evidence_private.calculate_avr(date,text)'::regprocedure);
begin
 if strpos(src,'avr_missed_signups(')>0 then return;end if;
 if strpos(src,'s.period_start<=today')=0 or strpos(src,' ), automatic as (')=0 or strpos(src,' ), ledger as (')=0
  or strpos(src,'p.id uid,p.hp,x.score')=0 or strpos(src,'join players p on p.id=x.uid')=0
  or strpos(src,'abs(o.hp-r.hp),o.uid')=0 then raise exception 'Review AVR definition before applying storm changes';end if;
 -- The same fixed start applies to Recent, Lifetime and shortfall history.
 -- Use the period being scored, never the import timestamp.
 src:=replace(src,'s.period_start<=today',$code$s.period_start between date '2026-12-07' and today$code$);
 src:=replace(src,'p.id uid,p.hp,x.score','p.id uid,coalesce(s.hero,p.hp) hp,s.s1,x.score');
 src:=replace(src,'join players p on p.id=x.uid',$code$join players p on p.id=x.uid
  left join nova_evidence_private.avr_storm_roster s on s.event_id=v.id and s.uid=p.id and s.day=v.d and s.mode=v.mode$code$);
 src:=replace(src,'abs(o.hp-r.hp),o.uid',$code$
    case when r.s1>0 and o.s1>0 and r.hp>0 then
     0.75*abs(o.s1-r.s1)/r.s1+0.25*abs(o.hp-r.hp)/r.hp
    else abs(o.hp-r.hp)/nullif(r.hp,0) end,o.uid$code$);
 src:=replace(src,' ), automatic as (',$code$ ), missed as (
  select m.* from nova_evidence_private.avr_missed_signups(today) m
  where not exists(select from away a where a.k=m.k and m.d between a.d1 and a.d2)
    and not exists(select from cards c where c.k=m.k and c.d=m.d and c.mode=m.mode)
    and not exists(select from games g where g.k=m.k and g.d=m.d and g.mode=m.mode)
    and not exists(select from slots s where s.d=m.d and s.mode=m.mode and s.copies>1)
 ), automatic as (
  select d,mode||'-signup' category,null::numeric v from missed where k=history_for
  union all$code$);
 src:=replace(src,' ), ledger as (',$code$ ), ledger as (
  select k,d,mode||d::text id,1 cost,mode||'-signup' category from missed
  union all$code$);
 execute src;
end $install$;
-- A leader can report missing protection on any server day. Future days
-- and duplicate active incidents remain blocked by the original guard.
do $shield$
declare
 src text:=pg_get_functiondef('nova_evidence_private.avr_ledger(jsonb)'::regprocedure);
 restriction text:=$old$ or (args->>'category'='shield' and extract(isodow from d)<>6)$old$;
begin
 if strpos(src,restriction)>0 then execute replace(src,restriction,'');
 elsif src !~ 'if d is null or d>today[[:space:]]+then' then raise exception 'Review ledger date guard';end if;
end $shield$;
-- Keep the old snapshot for the archive. Comparisons start with the first
-- Monday checkpoint calculated under the new rules.
create or replace function nova_evidence_private.roster_avr(actor text) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare
 today date := (now() at time zone 'Etc/GMT+2')::date;
 previous jsonb;
begin
 if not nova_evidence_private.avr_leader(actor) then return '{"allowed":false}'::jsonb; end if;
 select ratings into previous from nova_evidence_private.avr_weekly
 where week>date '2026-12-07' and week=date_trunc('week',today)::date;
 return jsonb_build_object('allowed',true,'ratings',(
   select coalesce(jsonb_object_agg(k,r || jsonb_build_object('previous',previous->k->'overall')),'{}')
   from jsonb_each(nova_evidence_private.calculate_avr(today)) t(k,r)
 ));
end $$;
revoke all on function nova_evidence_private.roster_avr(text) from public,anon,authenticated;

commit;
