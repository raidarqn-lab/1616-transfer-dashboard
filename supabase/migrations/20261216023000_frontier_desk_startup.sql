-- The desk, inbox and toolkit do not need every imported contact.
-- Run this index outside a transaction so directory writes can continue.
create index concurrently if not exists frontier_desk_players_v1
on transfer_private.portal_records(key) where kind='players' and
 (payload->>'general' is distinct from 'true' or payload->>'deleted'='true'
  or payload->>'prospect'='true' or coalesce(payload->>'group','')<>''
  or coalesce(payload->>'assignedTo','')<>'' or coalesce(payload->>'transferDirection','')<>''
  or coalesce(payload->>'confirmedSeat','')<>''
  or payload ?| array['applicationId','applicationIds','mergedInto','ownershipEvents','reminders']);

begin;
set local lock_timeout='2s';
create or replace function public.transfer_portal_desk_state(actor_email text, extra_keys text[] default '{}')
returns json language plpgsql stable security definer set search_path = '' as $desk$
declare authz jsonb; result json;
begin
 authz:=public.transfer_portal_profile_state(actor_email);
 if cardinality(extra_keys)>300 then raise exception 'Too many player keys'; end if;
 -- Keep both ends of links and conversations even for otherwise passive contacts.
 with other as materialized (
   select kind,key,payload,revision from transfer_private.portal_records where kind<'players'
   union all
   select kind,key,payload,revision from transfer_private.portal_records where kind>'players'
 ), needed as (
   select key from transfer_private.portal_records where kind='players' and
   (payload->>'general' is distinct from 'true' or payload->>'deleted'='true'
    or payload->>'prospect'='true' or coalesce(payload->>'group','')<>''
    or coalesce(payload->>'assignedTo','')<>'' or coalesce(payload->>'transferDirection','')<>''
    or coalesce(payload->>'confirmedSeat','')<>''
    or payload ?| array['applicationId','applicationIds','mergedInto','ownershipEvents','reminders'])
   union select unnest(extra_keys)
   union select payload->>'playerId' from other where kind in ('pings','questionStates','resetRequests')
   union select unnest(array[link->>'a',link->>'b',link->>'mainId'])
     from other cross join lateral jsonb_array_elements(case when kind='shared' and key='accountLinks'
       and jsonb_typeof(payload->'data')='array' then payload->'data' else '[]'::jsonb end) link
 ), included as (
   select * from other
   union all
   select r.kind,r.key,r.payload,r.revision from needed n
   cross join lateral (select * from transfer_private.portal_records
     where kind='players' and key=n.key limit 1) r
 ), buckets as (
   select kind,json_object_agg(key,payload||jsonb_build_object('_rev',revision)) records
   from included group by kind
 )
 select json_build_object('revision',authz->'revision','role',authz->'role','adminEmail',authz->'adminEmail',
   'state',coalesce(json_object_agg(kind,records),'{}'::json)) into result from buckets;
 return result;
end $desk$;
revoke all on function public.transfer_portal_desk_state(text,text[]) from public,anon,authenticated;
grant execute on function public.transfer_portal_desk_state(text,text[]) to service_role;

-- Strictly read-only projection. Saves always re-read the authoritative records.
create or replace function public.transfer_portal_contact_page(actor_email text, cursor_key text, expected_revision bigint)
returns json language plpgsql stable security definer set search_path = '' as $page$
declare authz jsonb; result json;
begin
 authz:=public.transfer_portal_profile_state(actor_email);
 if expected_revision is distinct from (authz->>'revision')::bigint then return '{"retry":true}'::json; end if;
 with page as materialized (
   select key,revision,payload from transfer_private.portal_records
   where kind='players' and key>coalesce(cursor_key,'') order by key limit 1000
 )
 select json_build_object('revision',authz->'revision','role',authz->'role',
   'next',case when count(*)=1000 then max(r.key) end,
   'records',coalesce(json_agg(json_build_object('key',r.key,'rev',r.revision,
      'value',r.payload-array['fieldSources','lastDirectoryRefresh'],
      'alias',n.payload->'data'->r.key) order by r.key)
      filter(where r.payload->>'general'='true'),'[]'::json))
 into result from page r left join transfer_private.portal_records n on n.kind='derivedNames'
   and n.key=right('00'||r.key,2);
 return result;
end $page$;
revoke all on function public.transfer_portal_contact_page(text,text,bigint) from public,anon,authenticated;
grant execute on function public.transfer_portal_contact_page(text,text,bigint) to service_role;
commit;
