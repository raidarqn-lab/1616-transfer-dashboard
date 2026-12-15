-- NvSP leadership history. Mail timestamps are distinct from scheduled start times.
-- The existing verified Siege scoring tables and AVR rules stay independent.
begin;
select pg_advisory_xact_lock(1616,227);
create table if not exists nova_evidence_private.event_mail (
 mail text primary key check(mail ~ '^[0-9a-f]{32}$'),
 kind text not null check(kind in ('mg','siege')),
 received timestamptz not null, day date not null check(day=(received at time zone 'Etc/GMT+2')::date),
 participants int not null check(participants>0), total bigint not null check(total>=0),
 stronghold smallint, unique(kind,received),
 check(case when kind='siege' then stronghold is not null and stronghold>0 else stronghold is null end)
);
create table if not exists nova_evidence_private.event_mail_rows (
 mail text references nova_evidence_private.event_mail(mail),
 player_uid text not null check(player_uid ~ '^[0-9]+$'),
 player_name text not null check(length(trim(player_name))>0),
 source_rank int not null check(source_rank>0),
 power bigint check(power>=0), level smallint check(level>0),
 damage bigint check(damage>=0), attacks int check(attacks>=0), mvp smallint check(mvp in(0,1)),
 wave smallint check(wave between 0 and 20),
 primary key(mail,player_uid), unique(mail,source_rank),
 check((wave is null and damage is not null and attacks is not null and mvp is not null)
    or (wave is not null and damage is null and attacks is null and mvp is null and power is not null))
);
create index if not exists event_mail_by_uid on nova_evidence_private.event_mail_rows(player_uid,mail);
alter table nova_evidence_private.event_mail enable row level security;
alter table nova_evidence_private.event_mail_rows enable row level security;
revoke all on nova_evidence_private.event_mail,nova_evidence_private.event_mail_rows from public,anon,authenticated;

-- Administrative import only. Identical retries are harmless. Different evidence must be reviewed.
create or replace function nova_evidence_private.import_event_mail(batch jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare
 item jsonb; h nova_evidence_private.event_mail%rowtype; records jsonb;
 saved int:=0; skipped int:=0; actual bigint; n int; last_place int; awards int;
begin
 if jsonb_typeof(batch) is distinct from 'array' or jsonb_array_length(batch)=0 then
  raise exception 'Expected reports';
 end if;
 perform pg_advisory_xact_lock(1616,227);
 for item in select value from jsonb_array_elements(batch) loop
  h:=row(item->>'mail', item->>'kind', (item->>'received')::timestamptz, (item->>'day')::date,
     (item->>'count')::int, (item->>'total')::bigint, (item->>'stronghold')::smallint);
  records:=item->'rows';
  if jsonb_typeof(records) is distinct from 'array' or jsonb_array_length(records)<>h.participants
     or exists(select from jsonb_array_elements(records) x where jsonb_typeof(x->'player_uid') is distinct from 'string')
  then raise exception 'Invalid participant list or non-text UID'; end if;
  insert into nova_evidence_private.event_mail select (h).* on conflict(mail) do nothing;
  if found then
   insert into nova_evidence_private.event_mail_rows
    select h.mail,x.player_uid,x.player_name,x.source_rank,x.power,x.level,x.damage,x.attacks,x.mvp,x.wave
    from jsonb_populate_recordset(null::nova_evidence_private.event_mail_rows,records) x;
   saved:=saved+1;
  else
   if not exists(select from nova_evidence_private.event_mail e where e is not distinct from h)
    or exists(
     (select x.player_uid,x.player_name,x.source_rank,x.power,x.level,x.damage,x.attacks,x.mvp,x.wave
      from jsonb_populate_recordset(null::nova_evidence_private.event_mail_rows,records) x)
     except all
     (select player_uid,player_name,source_rank,power,level,damage,attacks,mvp,wave
      from nova_evidence_private.event_mail_rows where mail=h.mail))
   then raise exception 'Conflicting report for %',h.day; end if;
   skipped:=skipped+1;
  end if;
  select count(*),max(source_rank),sum(case when h.kind='mg' then damage else wave end),sum(mvp)
   into n,last_place,actual,awards from nova_evidence_private.event_mail_rows where mail=h.mail
   and (damage is not null)=(h.kind='mg');
  if n<>h.participants or last_place<>n or actual is distinct from h.total or (h.kind='mg' and awards<>1)
   then raise exception 'Check ranks, MVP and totals for %',h.day; end if;
 end loop;
 return jsonb_build_object('inserted',saved,'unchanged',skipped);
end $fn$;
revoke all on function nova_evidence_private.import_event_mail(jsonb) from public,anon,authenticated;

-- A UID can have historical duplicate directory records. Only link unambiguous current profiles.
create or replace function nova_evidence_private.read_event_mail(actor text, before_time timestamptz)
returns jsonb language plpgsql stable security invoker set search_path='' as $fn$
begin
 if nova_evidence_private.avr_leader(actor) is not true then return '{"allowed":false}'::jsonb; end if;
 return (
  with candidates as materialized (
   select * from nova_evidence_private.event_mail
    where received<=now() and (before_time is null or received<before_time)
    order by received desc fetch first 12 rows with ties
  ), profiles as materialized (
   select payload->>'sourceUid' uid,min(key) k,min(payload->>'name') current_name
   from transfer_private.portal_records where kind='players' and nova_evidence_private.is_current_nvsp(payload)
   group by payload->>'sourceUid' having count(*)=1
  ), reports as (
   select e.received,jsonb_build_object('kind',e.kind,'day',e.day,'received',e.received,
     'time',to_char(e.received at time zone 'Etc/GMT+2','HH24:MI:SS'),
     'start',to_char(s.server_time,'HH24:MI'),'total',e.total,'stronghold',e.stronghold,
     'rows',(select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
       'uid',r.player_uid,'name',r.player_name,'key',p.k,'currentName',p.current_name,
       'rank',r.source_rank,'level',r.level,'power',r.power,'damage',r.damage,'attacks',r.attacks,
       'mvp',r.mvp,'wave',r.wave,'excused',case when e.kind='siege' then
        exists(select from nova_evidence_private.member_absences a where a.player_key=p.k
         and not a.cancelled and e.day between a.start_date and a.end_date) end)) order by r.source_rank)
      from nova_evidence_private.event_mail_rows r left join profiles p on p.uid=r.player_uid where r.mail=e.mail)
   ) obj from candidates e left join nova_evidence_private.siege_events s
    on e.kind='siege' and s.day=e.day and s.waves=e.total and s.stronghold=e.stronghold
  )
  select jsonb_build_object('allowed',true,'reports',coalesce(jsonb_agg(obj order by received desc),'[]'),
    'more',exists(select from nova_evidence_private.event_mail where received<(select min(received) from candidates)))
   from reports
 );
end $fn$;
revoke all on function nova_evidence_private.read_event_mail(text,timestamptz) from public,anon,authenticated;

-- Extend only the existing authenticated read route, preserving the deployed policy body.
do $install$
declare
 src text:=pg_get_functiondef('nova_evidence_private.avr_settings(jsonb)'::regprocedure);
 marker text:=$m$if op='avr-policy' and args->>'report'='siege' then$m$;
begin
 if position('nova_evidence_private.read_event_mail(' in src)>0 then return; end if;
 if position(marker in src)=0 or position('avr_leader(actor)' in src)=0
    or position('avr_leader(actor)' in src)>position(marker in src) then raise exception 'Review AVR gate'; end if;
 execute replace(src,marker,$branch$if op='avr-policy' and args->>'report'='event-history' then
  return nova_evidence_private.read_event_mail(actor,(args->>'beforeTime')::timestamptz);
 end if;
 $branch$||marker);
end $install$;
commit;
