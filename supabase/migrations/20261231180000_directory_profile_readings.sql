-- Read-only enrichment after All Players filters, rank calculation and paging.
-- Roll back by restoring the preceding nova_matching_store definition, then
-- drop nova_evidence_private.directory_profile_readings(jsonb,text).
begin;
set local lock_timeout='3s';

create or replace function nova_evidence_private.directory_profile_readings(items jsonb,actor text)
returns jsonb language plpgsql stable security invoker set search_path='' as $reader$
declare
 rows_ jsonb;
begin
 if jsonb_typeof(items) is distinct from 'array' then return items;end if;
 if jsonb_array_length(items) not between 1 and 100 then return items;end if;
 -- Use the same active leadership gate as player_intel, including other
 -- 1616 alliances visible to that leader. Never reuse user-editable data.
 if not exists(select from nova_evidence_private.hub_staff h
    where h.email=lower(actor) and h.status='active' and (h.role='master'
     or (h.role in ('r4','alliance_admin') and h.alliances @> '["NvSP"]'::jsonb))) then
  return (select jsonb_agg(case when jsonb_typeof(item)='object' then item-'profileReadings' else item end order by ord)
    from jsonb_array_elements(items) with ordinality r(item,ord));
 end if;
 with page as materialized (
  select ord,case when jsonb_typeof(item)='object' then item-'profileReadings' else item end item
  from jsonb_array_elements(items) with ordinality r(item,ord)
 ), matched as materialized (
  select r.ord,p.payload->>'sourceUid' uid
  from page r
  join transfer_private.portal_records p on p.kind='players' and p.key=r.item->>'key'
  where jsonb_typeof(r.item->'key')='string' and not(r.item ? 'error') and r.item->>'ok' is distinct from 'false'
    and p.payload->>'server'='1616' and r.item->>'server'='1616'
    and jsonb_typeof(p.payload->'sourceUid')='string' and p.payload->>'sourceUid' ~ '^[1-9][0-9]{5,19}$'
    and (not(r.item ? 'sourceUid') or r.item->'sourceUid'=p.payload->'sourceUid')
    and p.payload->>'deleted' is distinct from 'true' and p.payload->>'status' is distinct from 'deleted'
    and nullif(btrim(p.payload->>'mergedInto'),'') is null
    -- The UID index also catches an active duplicate on a different server.
    and not exists(select from transfer_private.portal_records other
     where other.kind='players' and other.payload->>'sourceUid'=p.payload->>'sourceUid'
       and other.key<>p.key and other.payload->>'deleted' is distinct from 'true'
       and other.payload->>'status' is distinct from 'deleted'
       and nullif(btrim(other.payload->>'mergedInto'),'') is null offset 0)
 ), board as materialized (
  select s.standings,s.observed_at,s.device_id from nova_scout_private.score_snapshots s
  where s.server_id=1616 and s.metric='thp' and s.period_type='server' and s.alliance_id is null
   and s.observed_at<=statement_timestamp() and exists(select from matched)
  order by s.observed_at desc,s.received_at desc,s.fingerprint desc limit 1
 ), thp as (
  select entry->>'uid' uid,min(entry->>'score')::bigint value,b.observed_at
  from board b join nova_scout_private.devices d on d.id=b.device_id and d.enabled
   join nova_scout_private.stats_publishers g on g.device_id=b.device_id and g.enabled
   cross join lateral jsonb_array_elements(case when jsonb_typeof(b.standings)='array'
    then case when jsonb_array_length(b.standings)<=100 then b.standings end end) entry
  group by entry->>'uid',b.observed_at
  having count(*)=1 and bool_and(jsonb_typeof(entry->'uid')='string'
    and jsonb_typeof(entry->'score')='number' and entry->>'score' ~ '^(0|[1-9][0-9]{0,11})$')
 ), recent as materialized (
  -- Fetch at most eight full observations per visible identity by profile_recent
  -- before expanding fields. Absent readings remain absent.
  select m.ord,s.observed_at,s.received_at,s.fingerprint,s.stats
  from matched m cross join lateral (
   select p.observed_at,p.received_at,p.fingerprint,p.stats,p.device_id
   from nova_scout_private.profile_readings p
   where p.server=1616 and p.uid=m.uid and p.observed_at<=statement_timestamp()
   order by p.observed_at desc,p.received_at desc,p.fingerprint desc limit 8
  ) s
  join nova_scout_private.devices d on d.id=s.device_id and d.enabled
  join nova_scout_private.stats_publishers g on g.device_id=s.device_id and g.enabled
 ), readings as (
  select m.ord,'thp' field,t.value,t.observed_at from matched m join thp t on t.uid=m.uid
  union all
  (select distinct on(r.ord,f.field) r.ord,f.field,(r.stats->>f.key_)::bigint,r.observed_at
   from recent r cross join (values ('gamePower','power'),('kills','kills'),('professionLevel','professionLevel'),('hq','hq')) f(field,key_)
   where jsonb_typeof(r.stats->f.key_)='number' and r.stats->>f.key_ ~
    case f.field when 'kills' then '^(0|[1-9][0-9]{0,11})$' when 'gamePower' then '^[1-9][0-9]{0,11}$'
      else '^([1-9][0-9]?|100)$' end
   order by r.ord,f.field,r.observed_at desc,r.received_at desc,r.fingerprint desc)
 ), assembled as (
  select ord,jsonb_object_agg(field,jsonb_build_object('value',value,'observedAt',observed_at)) data
  from readings group by ord
 )
 select jsonb_agg(case when a.data is null then p.item
   else p.item||jsonb_build_object('profileReadings',a.data) end order by p.ord)
 into rows_ from page p left join assembled a using(ord);
 return rows_;
end $reader$;
revoke all on function nova_evidence_private.directory_profile_readings(jsonb,text)
 from public,anon,authenticated,service_role;

do $patch$
declare
 reader regprocedure:='public.nova_matching_store(text,jsonb)'::regprocedure;
 src text:=pg_get_functiondef(reader);
 anchor constant text:='-- directory_profile_flag_response_v1';
begin
 if has_function_privilege('anon',reader,'execute') or has_function_privilege('authenticated',reader,'execute')
   or to_regclass('transfer_private.portal_player_uid') is null
   or to_regclass('nova_scout_private.profile_recent') is null
   or to_regclass('nova_scout_private.score_standings_scope') is null
   or strpos(src,'-- profile_gender_directory_v1')=0 or cardinality(string_to_array(src,anchor))<>2
 then raise exception 'Review All Players read path, grants and indexed Scout sources';end if;
 if strpos(src,'-- directory_scout_readings_v1')>0 then return;end if;
 execute replace(src,anchor,$add$
 -- directory_scout_readings_v1
 -- Other pickers also use directoryView but do not request a roster week
 -- and an explicit duelView=false. Leave those response shapes untouched.
 if action='player-search' and args->'directoryView'='true'::jsonb and args->'browse'='true'::jsonb
   and args->'duelView'='false'::jsonb and args->>'week' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
   and nullif(args->>'operation','') is null and jsonb_typeof(result)='object'
   and not(result ? 'error') and result->>'ok' is distinct from 'false'
   and jsonb_typeof(result->'players')='array' then
  result:=jsonb_set(result,'{players}',nova_evidence_private.directory_profile_readings(
   result->'players',args->>'staffEmail'));
 end if;
 $add$||anchor);
end $patch$;
commit;
