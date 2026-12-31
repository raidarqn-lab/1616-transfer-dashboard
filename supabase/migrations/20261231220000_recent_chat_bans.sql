-- Read only the latest matching report per player. To roll back, remove
-- this operation from the profile dispatcher, then drop the helper and index.
begin;
set local lock_timeout='2s';
create index if not exists chat_reports_ended on nova_scout_private.chat_reports
 ((least(ends_at,cleared_at)) desc,uid) where revised_at is null;
create or replace function nova_evidence_private.recent_chat_bans(actor text)
returns jsonb language plpgsql stable security invoker set search_path='' as $body$
declare as_of timestamptz:=statement_timestamp(); result jsonb;
begin
 if not exists(select from nova_evidence_private.hub_staff h where h.email=lower(actor) and h.status='active'
  and (h.role='master' or (h.role in ('r4','alliance_admin') and h.alliances @> '["NvSP"]'::jsonb)))
 then return '{"allowed":false}'; end if;
 with current_reports as (
  select c.uid,c.server,c.ends_at,c.observed_at,null::timestamptz cleared_at,c.device_id,true active
  from nova_scout_private.chat_deadlines c
  where c.ends_at>as_of and c.observed_at<=as_of
 ), recent as (
  select h.uid,h.server,h.ends_at,h.last_seen_at observed_at,h.cleared_at,h.device_id,false active
  from nova_scout_private.chat_reports h
  join nova_scout_private.chat_deadlines c on c.uid=h.uid and c.server=h.server and (c.ends_at is null or c.ends_at<=as_of)
  where h.revised_at is null and least(h.ends_at,h.cleared_at)>as_of-interval '7 days' and least(h.ends_at,h.cleared_at)<=as_of
    and h.last_seen_at<=as_of and (h.cleared_at is null or h.cleared_at<=as_of)
 ), candidates as (
  select * from current_reports union all select * from recent
 ), matched as (
  select distinct on(c.uid) p.key,p.payload->>'name' as name,p.payload->>'alliance' alliance,
   c.server::text as server,c.active,c.ends_at,c.observed_at,c.cleared_at,least(c.ends_at,c.cleared_at) ended
  from candidates c
  join nova_scout_private.devices d on d.id=c.device_id and d.enabled
  join nova_scout_private.stats_publishers g on g.device_id=c.device_id and g.enabled
  join transfer_private.portal_records p on p.kind='players' and p.payload->>'sourceUid'=c.uid
   and jsonb_typeof(p.payload->'sourceUid')='string' and p.payload->>'server'=c.server::text
   and p.payload->>'deleted' is distinct from 'true' and p.payload->>'status' is distinct from 'deleted'
   and nullif(btrim(p.payload->>'mergedInto'),'') is null and nullif(btrim(p.payload->>'name'),'') is not null
  where not exists(select from transfer_private.portal_records other
    where other.kind='players' and other.payload->>'sourceUid'=c.uid and other.key<>p.key
     and other.payload->>'deleted' is distinct from 'true' and other.payload->>'status' is distinct from 'deleted'
     and nullif(btrim(other.payload->>'mergedInto'),'') is null offset 0)
  order by c.uid,c.active desc,least(c.ends_at,c.cleared_at) desc,c.observed_at desc,c.ends_at desc
 ), top_rows as (
  select *,case when active then extract(epoch from ends_at) else -extract(epoch from ended) end priority
  from matched order by active desc,priority,key limit 20
 )
 select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('key',key,'name',name,'server',server,'alliance',alliance,
  'observedAt',observed_at,'endsAt',ends_at,'clearedAt',cleared_at)) order by active desc,priority,key)
 into result from top_rows;
 return jsonb_build_object('allowed',true,'rows',coalesce(result,'[]'::jsonb),'asOf',as_of);
end $body$;
revoke all on function nova_evidence_private.recent_chat_bans(text) from public,anon,authenticated,service_role;
do $route$
declare src text:=pg_get_functiondef('public.nova_bounty_store(text,jsonb)'::regprocedure);
 marker text:=$m$if action='profile' and args->>'profileOperation' in
    ('overview-absences','overview-conduct','overview-discord') then$m$;
begin
 if has_function_privilege('anon','public.nova_bounty_store(text,jsonb)','execute') or
    has_function_privilege('authenticated','public.nova_bounty_store(text,jsonb)','execute') or
    cardinality(string_to_array(src,marker))<>2 then raise exception 'Review overview dispatcher';end if;
 if strpos(src,'nova_evidence_private.recent_chat_bans(')=0 then
  execute replace(src,marker,$new$if action='profile' and args->>'profileOperation'='overview-chat-bans' then
   return nova_evidence_private.recent_chat_bans(args->>'staffEmail');
  end if;
  $new$||marker);
 end if;
end $route$;
-- Only the batch-profile path feeds this card.
do $legend$
declare d jsonb;entries jsonb;
begin
 select payload into strict d from nova_evidence_private.lw_field_legend where singleton for update;
 select jsonb_agg(case when f->>'path'='get.user.info.multi.uids[].chatBanTime' then
   f||jsonb_build_object('scout','Leadership Overview → Recent bans, roster, All Players, Player Profile and Player history')
   else f end order by ord) into entries from jsonb_array_elements(d->'fields') with ordinality e(f,ord);
 if not exists(select 1 from jsonb_array_elements(entries) f where f->>'path'='get.user.info.multi.uids[].chatBanTime')
 then raise exception 'Apply the chat fields legend first';end if;
 update nova_evidence_private.lw_field_legend set payload=jsonb_set(d,'{fields}',entries),updated_at=clock_timestamp() where singleton;
end $legend$;
commit;
