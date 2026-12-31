-- Requires 20261231210000. Restore the preceding dispatchers before removing
-- the helper. No countdown data is written to editable or member records.
begin;
set local lock_timeout='3s';
create or replace function nova_evidence_private.chat_warning_rows(items jsonb,actor text)
returns jsonb language sql stable security invoker set search_path='' as $rows$
 with allowed as materialized (
  select 1 from nova_evidence_private.hub_staff h where h.email=lower(actor) and h.status='active'
   and (h.role='master' or (h.role in ('r4','alliance_admin') and h.alliances @> '["NvSP"]'::jsonb)) limit 1
 ), active as materialized (
  select c.uid,c.server::text zone,jsonb_build_object('endsAt',c.ends_at,'observedAt',c.observed_at,'server',c.server) warning
  from nova_scout_private.chat_deadlines c
  join nova_scout_private.devices d on d.id=c.device_id and d.enabled
  join nova_scout_private.stats_publishers g on g.device_id=c.device_id and g.enabled
  where exists(select from allowed) and c.ends_at>statement_timestamp() and c.observed_at<=statement_timestamp()
 )
 select coalesce(jsonb_agg(case when jsonb_typeof(item)<>'object' then item
  when a.warning is null then item-'chatRestriction'
  else item||jsonb_build_object('chatRestriction',a.warning) end order by ord),'[]'::jsonb)
 from jsonb_array_elements(items) with ordinality r(item,ord)
 left join transfer_private.portal_records p on p.kind='players' and p.key=item->>'key'
   and exists(select from active) and jsonb_typeof(item->'key')='string'
   and not(item ? 'error') and item->>'ok' is distinct from 'false'
   and jsonb_typeof(p.payload->'sourceUid')='string' and item->>'server'=p.payload->>'server'
   and (not(item ? 'sourceUid') or item->'sourceUid'=p.payload->'sourceUid')
   and p.payload->>'deleted' is distinct from 'true' and p.payload->>'status' is distinct from 'deleted'
   and nullif(btrim(p.payload->>'mergedInto'),'') is null
 left join active a on a.uid=p.payload->>'sourceUid' and a.zone=p.payload->>'server'
  and not exists(select from transfer_private.portal_records other
    where other.kind='players' and other.payload->>'sourceUid'=a.uid and other.key<>p.key
    and other.payload->>'deleted' is distinct from 'true' and other.payload->>'status' is distinct from 'deleted'
    and nullif(btrim(other.payload->>'mergedInto'),'') is null offset 0)
$rows$;
revoke all on function nova_evidence_private.chat_warning_rows(jsonb,text) from public,anon,authenticated,service_role;
-- Limit by exact UID and server before constructing the history.
create or replace function nova_evidence_private.chat_history(item jsonb,actor text)
returns jsonb language sql stable security invoker set search_path='' as $history$
 select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
  'server',server,'firstSeenAt',first_seen_at,'lastSeenAt',last_seen_at,
  'endsAt',ends_at,'clearedAt',cleared_at,'revisedAt',revised_at))
  order by first_seen_at desc,ends_at desc)
 from (
  select c.* from transfer_private.portal_records p
  join nova_scout_private.chat_reports c on c.uid=p.payload->>'sourceUid'
   and c.server=case when p.payload->>'server' ~ '^[1-9][0-9]{0,5}$' then (p.payload->>'server')::int end
  join nova_scout_private.devices d on d.id=c.device_id and d.enabled
  join nova_scout_private.stats_publishers g on g.device_id=c.device_id and g.enabled
  where p.kind='players' and p.key=item->>'key' and jsonb_typeof(item->'key')='string'
   and jsonb_typeof(p.payload->'sourceUid')='string' and item->>'server'=p.payload->>'server'
   and (not(item ? 'sourceUid') or item->'sourceUid'=p.payload->'sourceUid')
   and p.payload->>'deleted' is distinct from 'true' and p.payload->>'status' is distinct from 'deleted'
   and nullif(btrim(p.payload->>'mergedInto'),'') is null
   and not exists(select from transfer_private.portal_records other
    where other.kind='players' and other.payload->>'sourceUid'=p.payload->>'sourceUid' and other.key<>p.key
     and other.payload->>'deleted' is distinct from 'true' and other.payload->>'status' is distinct from 'deleted'
     and nullif(btrim(other.payload->>'mergedInto'),'') is null offset 0)
   and exists(select from nova_evidence_private.hub_staff h where h.email=lower(actor) and h.status='active'
    and (h.role='master' or (h.role in ('r4','alliance_admin') and h.alliances @> '["NvSP"]'::jsonb)))
   and c.last_seen_at<=statement_timestamp() and c.revised_at is distinct from c.first_seen_at
  order by c.first_seen_at desc,c.ends_at desc limit 30
 ) reports
$history$;
revoke all on function nova_evidence_private.chat_history(jsonb,text) from public,anon,authenticated,service_role;
do $patch$
declare
 s text:=pg_get_functiondef('public.nova_matching_store(text,jsonb)'::regprocedure);
 b text:=pg_get_functiondef('public.nova_bounty_store(text,jsonb)'::regprocedure);
 anchor text:='-- directory_profile_flag_response_v1';
 detail text:='-- profile_gender_detail_v1';
begin
 if strpos(s,'-- chat_warning_v1')>0 and strpos(b,'-- chat_warning_v1')>0 then return;end if;
 if cardinality(string_to_array(s,anchor))<>2 or cardinality(string_to_array(b,detail))<>2
  or exists(select from (values ('anon'),('authenticated')) roles(r)
   where has_function_privilege(r,'public.nova_matching_store(text,jsonb)','execute')
    or has_function_privilege(r,'public.nova_bounty_store(text,jsonb)','execute'))
 then raise exception 'Review changed leadership dispatchers';end if;
 execute replace(s,anchor,$add$
 -- chat_warning_v1
 if action='player-search' and args->'browse'='true'::jsonb and args->'duelView'='false'::jsonb
  and args->>'week' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' and nullif(args->>'operation','') is null then
  if args->'directoryView'='true'::jsonb and jsonb_typeof(result)='object'
   and not(result ? 'error') and result->>'ok' is distinct from 'false'
   and jsonb_typeof(result->'players')='array' then
   result:=jsonb_set(result,'{players}',nova_evidence_private.chat_warning_rows(result->'players',args->>'staffEmail'));
  elsif args->>'alliance'='NvSP' and args->>'server'='1616' and jsonb_typeof(result)='array' then
   result:=nova_evidence_private.chat_warning_rows(result,args->>'staffEmail');
  end if;
 end if;
 $add$||anchor);
 execute replace(b,detail,$add$
 -- chat_warning_v1
 if action='profile' and jsonb_typeof(result)='object' then
  result:=result-'chatRestriction'-'chatRestrictionHistory';
  if jsonb_typeof(result->'details')='object' then
   result:=result #- '{details,chatRestriction}' #- '{details,chatRestrictionHistory}';
   if nullif(args->>'profileOperation','') is null and nullif(args->>'hrOperation','') is null
    and coalesce(args->>'photoHistoryOnly','false')='false' and not(result ? 'error')
    and result->>'ok' is distinct from 'false' and result->>'key'=args->>'playerKey' then
    declare warning_ jsonb:=nova_evidence_private.chat_warning_rows(
     jsonb_build_array((result->'details')||jsonb_build_object('key',result->'key')),
     args->>'staffEmail')->0->'chatRestriction';
    history_ jsonb:=nova_evidence_private.chat_history(
     (result->'details')||jsonb_build_object('key',result->'key'),args->>'staffEmail');
    begin
     if history_ is not null then result:=jsonb_set(result,'{chatRestrictionHistory}',history_);end if;
     if warning_ is not null then result:=jsonb_set(result,'{chatRestriction}',warning_);end if;
    end;
   end if;
  end if;
 end if;
 $add$||detail);
end $patch$;
commit;
