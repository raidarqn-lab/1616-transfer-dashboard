-- Authenticated tracker uploads provide THP independently of the rankings.
-- A pending lineup can supply a measurement without confirming participation.
begin;
set local lock_timeout='5s';
create or replace view nova_evidence_private.storm_thp_uploads as
 select id from nova_evidence_private.data_inbox i
 where i.alliance='NvSP' and i.state in ('applied','pending') and i.key_id is not null
  and i.uploaded_at>=now()-interval '7 days'
  and i.kind in ('desert_lineup','canyon_lineup','desert_battle_preparation','canyon_battle_preparation')
  and i.kind=i.payload->>'mode' and i.payload#>>'{context,alliance,alliance_abbr}'='NvSP'
  and i.source like 'NOVA Tracker %';
revoke all on nova_evidence_private.storm_thp_uploads from public,anon,authenticated;

create or replace view nova_evidence_private.storm_thp_readings as
with reports as materialized (
 select i.id,i.kind,i.uploaded_at,i.payload,i.payload_hash,
  case when i.payload->>'exported_at' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T.*(Z|[+-][0-9]{2}:[0-9]{2})$'
    and pg_input_is_valid(i.payload->>'exported_at','timestamp with time zone')
   then (i.payload->>'exported_at')::timestamptz end exported
 from nova_evidence_private.data_inbox i
 join nova_evidence_private.storm_thp_uploads u using(id)
), readings as (
 select i.id,i.kind,i.uploaded_at,i.payload_hash,i.exported,r->>'uid' uid,
  case when jsonb_typeof(r->'hero_power')='number' and r->>'hero_power' ~ '^[1-9][0-9]{0,14}$'
   then (r->>'hero_power')::bigint end hp,
  case when r->>'observed_at' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T.*(Z|[+-][0-9]{2}:[0-9]{2})$'
      and pg_input_is_valid(r->>'observed_at','timestamp with time zone')
     then (r->>'observed_at')::timestamptz
    when r->>'observed_at' is null and i.kind in ('desert_battle_preparation','canyon_battle_preparation')
     and i.payload#>>'{context,week_start}' between
        to_char((i.exported at time zone 'UTC')-interval '7 days','YYYY-MM-DD')
        and to_char((i.exported at time zone 'UTC')+interval '1 day','YYYY-MM-DD')
     then i.exported end measured,
  r->>'observed_at' is not null as direct
 from reports i cross join lateral jsonb_array_elements(case when jsonb_typeof(i.payload->'records')='array'
     then i.payload->'records' else '[]'::jsonb end) r
 where jsonb_typeof(r->'uid')='string' and r->>'uid' ~ '^[1-9][0-9]{0,29}$'
   and r->>'hero_power' is distinct from r->>'power' and r->>'hero_power' is distinct from r->>'army_power'
   and i.exported between now()-interval '7 days' and least(i.uploaded_at,now())+interval '10 minutes'
), ranked as (
 select *,dense_rank() over(partition by uid order by measured desc) as recency
 from readings where hp>0 and measured between now()-interval '7 days' and least(exported,now())+interval '10 minutes'
), current_reading as (
 select *,min(hp) over(partition by uid) low,max(hp) over(partition by uid) high
 from ranked where recency=1
)
select distinct on(uid) uid,hp,measured,direct,kind,id,uploaded_at,payload_hash
 from current_reading where low=high order by uid,direct desc,uploaded_at desc,id;
revoke all on nova_evidence_private.storm_thp_readings from public,anon,authenticated;

create or replace function nova_evidence_private.refresh_storm_thp()
returns integer language plpgsql security invoker set search_path='' as $sync$
declare
 c transfer_private.portal_control; r record; evidence jsonb; next_player jsonb;
 changes jsonb:='[]'; result jsonb; changed integer:=0;
begin
 select * into strict c from transfer_private.portal_control where singleton for update;
 for r in
  with matches as (
   select s.*,p.key,p.payload,count(*) over(partition by s.uid) n
   from nova_evidence_private.storm_thp_readings s
   cross join lateral (
    select key,payload from transfer_private.portal_records
    where kind='players' and payload->>'sourceUid'=s.uid
      and payload->>'deleted' is distinct from 'true' and payload->>'status' is distinct from 'deleted'
      and nullif(payload->>'mergedInto','') is null limit 2
   ) p
  )
  select * from matches m where n=1 and payload->>'server'='1616'
   and (nova_evidence_private.is_current_nvsp(payload) or
       (payload->>'general'='true' and payload->>'prospect' is distinct from 'true'
         and nullif(payload->>'alliance','') is null))
   and not exists(
    select from (values ('power'),('heroPowerRaw')) f(k)
    cross join lateral (select payload#>>array['fieldSources',k,'observedAt'] stamp) prior
    where stamp is not null and case when pg_input_is_valid(stamp,'timestamp with time zone')
       then stamp::timestamptz>=m.measured else true end)
  order by key
 loop
  evidence:=jsonb_build_object('source','NOVA Tracker / Storm','sourceKind',r.kind,'sourceField','hero_power',
    'uid',r.uid,'observedAt',r.measured,'retrievedAt',r.uploaded_at,'sourceValue',r.hp,
    'observationBasis',case when r.direct then 'observed_at' else 'exported_at' end,'payloadHash',r.payload_hash);
  next_player:=r.payload||jsonb_build_object('power',r.hp::numeric/1000000,'heroPowerRaw',r.hp,
    'fieldSources',coalesce(nullif(r.payload->'fieldSources','null'),'{}')||
     jsonb_build_object('power',evidence,'heroPowerRaw',evidence));
  changes:=changes||jsonb_build_array(jsonb_build_object('kind','players','key',r.key,'value',next_player));
  if jsonb_array_length(changes)=100 then
   result:=public.transfer_portal_commit(c.admin_email,c.revision,'storm-thp-'||gen_random_uuid(),changes);
   if result->>'retry'='true' or jsonb_array_length(result->'events') is distinct from 100
    then raise exception 'Incomplete Storm THP commit';end if;
   c.revision:=(result->>'revision')::bigint;changed:=changed+100;changes:='[]';
  end if;
 end loop;
 if jsonb_array_length(changes)>0 then
  result:=public.transfer_portal_commit(c.admin_email,c.revision,'storm-thp-'||gen_random_uuid(),changes);
  if result->>'retry'='true' or jsonb_array_length(result->'events') is distinct from jsonb_array_length(changes)
   then raise exception 'Incomplete Storm THP commit';end if;
  changed:=changed+jsonb_array_length(changes);
 end if;
 return changed;
end $sync$;
revoke all on function nova_evidence_private.refresh_storm_thp() from public,anon,authenticated;

-- Process each group of uploads outside the upload request. No tasks are
-- queued on the client. A failed transaction rolls back the receipts too.
create table if not exists nova_evidence_private.storm_thp_receipts (
 id uuid primary key, processed_at timestamptz not null default now()
);
alter table nova_evidence_private.storm_thp_receipts enable row level security;
revoke all on nova_evidence_private.storm_thp_receipts from public,anon,authenticated;

create or replace function nova_evidence_private.process_storm_thp()
returns integer language plpgsql security invoker set search_path='' as $process$
begin
 if not pg_try_advisory_xact_lock(1616,3804) then return 0;end if;
 insert into nova_evidence_private.storm_thp_receipts(id)
  select u.id from nova_evidence_private.storm_thp_uploads u
  where not exists(select from nova_evidence_private.storm_thp_receipts p where p.id=u.id)
  on conflict do nothing;
 if not found then return 0;end if;
 return nova_evidence_private.refresh_storm_thp();
end $process$;
revoke all on function nova_evidence_private.process_storm_thp() from public,anon,authenticated;
select cron.schedule('nvsp-storm-current-thp','*/5 * * * *',
 'select nova_evidence_private.process_storm_thp()');
select nova_evidence_private.process_storm_thp() as updated;
commit;
