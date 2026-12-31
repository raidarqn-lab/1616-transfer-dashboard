-- Overview only exposes active, unexpired deadlines. Profile history remains separate.
-- To roll back restore the preceding helper and ended index.
begin;
set local lock_timeout='2s';
drop index if exists nova_scout_private.chat_reports_ended;
create or replace function nova_evidence_private.recent_chat_bans(actor text)
returns jsonb language plpgsql stable security invoker set search_path='' as $body$
declare as_of timestamptz:=statement_timestamp(); result jsonb;
begin
 if not exists(select from nova_evidence_private.hub_staff h where h.email=lower(actor) and h.status='active'
  and (h.role='master' or (h.role in ('r4','alliance_admin') and h.alliances @> '["NvSP"]'::jsonb)))
 then return '{"allowed":false}'; end if;
 with matched as (
  select p.key,p.payload->>'name' as name,p.payload->>'alliance' alliance,
   c.server::text as server,c.ends_at,c.observed_at
  from nova_scout_private.chat_deadlines c
  join nova_scout_private.devices d on d.id=c.device_id and d.enabled
  join nova_scout_private.stats_publishers g on g.device_id=c.device_id and g.enabled
  join transfer_private.portal_records p on p.kind='players' and p.payload->>'sourceUid'=c.uid
   and jsonb_typeof(p.payload->'sourceUid')='string' and p.payload->>'server'=c.server::text
   and p.payload->>'deleted' is distinct from 'true' and p.payload->>'status' is distinct from 'deleted'
   and nullif(btrim(p.payload->>'mergedInto'),'') is null and nullif(btrim(p.payload->>'name'),'') is not null
  where c.ends_at>as_of and c.observed_at<=as_of
   and not exists(select from transfer_private.portal_records other
    where other.kind='players' and other.payload->>'sourceUid'=c.uid and other.key<>p.key
     and other.payload->>'deleted' is distinct from 'true' and other.payload->>'status' is distinct from 'deleted'
     and nullif(btrim(other.payload->>'mergedInto'),'') is null offset 0)
  order by c.ends_at,p.key limit 20
 )
 select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('key',key,'name',name,'server',server,'alliance',alliance,
  'observedAt',observed_at,'endsAt',ends_at)) order by ends_at,key)
 into result from matched;
 return jsonb_build_object('allowed',true,'rows',coalesce(result,'[]'::jsonb),'asOf',as_of);
end $body$;
revoke all on function nova_evidence_private.recent_chat_bans(text) from public,anon,authenticated,service_role;
commit;
