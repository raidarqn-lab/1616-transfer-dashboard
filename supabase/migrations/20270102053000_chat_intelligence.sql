-- Read-only leadership report. Roll back by removing the chat_intelligence
-- branch from nova_bounty_store, dropping the helper and restoring the legend.
begin;
set local lock_timeout='2s';
create or replace function nova_evidence_private.chat_intelligence(args jsonb)
returns jsonb language plpgsql stable security invoker set search_path='' as $body$
declare
 as_of constant timestamptz:=statement_timestamp();
 zone_ text:=btrim(coalesce(args->>'server',''));
 tag_ text:=lower(btrim(coalesce(args->>'alliance','')));
 query_ text:=lower(btrim(coalesce(args->>'search','')));
 state_ text:=coalesce(nullif(args->>'status',''),'active');
 skip_ int;
 result jsonb;
begin
 if not exists(select from nova_evidence_private.hub_staff h
  where h.email=lower(args->>'staffEmail') and h.status='active'
   and (h.role='master' or (h.role in ('r4','alliance_admin') and h.alliances @> '["NvSP"]'::jsonb)))
 then return '{"allowed":false}';end if;
 if (zone_<>'' and zone_!~'^[1-9][0-9]{0,5}$') or length(tag_)>80 or length(query_)>120
  or state_ not in ('active','expired','clear','unknown','history','all')
  or coalesce(args->>'offset','0')!~'^[0-9]{1,9}$'
 then raise exception 'Invalid report filters' using errcode='22023';end if;
 skip_:=coalesce((args->>'offset')::int,0);

 -- Count duplicates before filtering, including collisions on another server.
 -- Keep player documents out of the sort, projection and history reads.
 with directory as (
  select p.key,p.payload->>'sourceUid' uid,p.payload->>'name' name,
   p.payload->>'server' server,nullif(btrim(p.payload->>'alliance'),'') alliance,
   jsonb_typeof(p.payload->'sourceUid')='string' valid_uid,
   count(*) over(partition by p.payload->>'sourceUid') copies
  from transfer_private.portal_records p
  where p.kind='players' and p.payload->>'deleted' is distinct from 'true'
   and p.payload->>'status' is distinct from 'deleted' and nullif(btrim(p.payload->>'mergedInto'),'') is null
   and p.payload->>'sourceUid' ~ '^[1-9][0-9]{5,19}$'
 ), publishers as materialized (
  select d.id from nova_scout_private.devices d join nova_scout_private.stats_publishers g
   on g.device_id=d.id and g.enabled where d.enabled
 ), current_readings as (
  select c.* from nova_scout_private.chat_deadlines c join publishers d on d.id=c.device_id
  where c.observed_at<=as_of
 ), reports as not materialized (
  select h.* from nova_scout_private.chat_reports h join publishers d on d.id=h.device_id
  where h.last_seen_at<=as_of and h.revised_at is distinct from h.first_seen_at
   and (h.cleared_at is null or h.cleared_at<=as_of) and (h.revised_at is null or h.revised_at<=as_of)
 ), history_summary as (
  -- One narrow row per reported identity. Avoid one history probe per player
  -- in a directory where most identities have never had a reported deadline.
  select r.uid,r.server,max(r.last_seen_at) last_seen_at,
   max(r.ends_at) filter(where r.last_seen_at=c.observed_at and r.ends_at<=c.observed_at
    and r.revised_at is null and r.cleared_at is null) expired_at
  from reports r left join current_readings c on c.uid=r.uid and c.server=r.server and c.ends_at is null
  group by r.uid,r.server
 ), readings as (
  select p.key,p.uid,p.name,p.server,p.alliance,c.observed_at,
   -- Scout stores NULL for zero, simultaneous disagreement and deadlines
   -- already past at observation. Recover only a corroborating same-time
   -- expired deadline. Never resurrect an older report after a later clear.
   coalesce(c.ends_at,h.expired_at) ends_at,
   h.last_seen_at
  from directory p
  left join current_readings c on c.uid=p.uid and c.server::text=p.server
  left join history_summary h on h.uid=p.uid and h.server::text=p.server
  where p.copies=1 and p.valid_uid and p.server ~ '^[1-9][0-9]{0,5}$' and nullif(btrim(p.name),'') is not null
   and (zone_='' or p.server=zone_) and (tag_='' or lower(p.alliance)=tag_)
   and (query_='' or strpos(lower(p.name),query_)>0 or p.uid=query_)
 ), classified as materialized (
  select *,case when observed_at is null then 'unknown' when ends_at is null then 'clear'
   when ends_at>as_of then 'active' else 'expired' end status
  from readings
 ), filtered as (
  select * from classified where state_='all' or status=state_ or (state_='history' and last_seen_at is not null)
 ), page as materialized (
  select *,row_number() over() ord from (
   select * from filtered
   order by case when state_='history' then last_seen_at end desc,
    case status when 'active' then 1 when 'expired' then 2 when 'clear' then 3 else 4 end,
    case when status='active' then ends_at end,ends_at desc,observed_at desc,lower(name),key
   limit 40 offset skip_
  ) ordered
 )
 select jsonb_build_object('allowed',true,'asOf',as_of,'total',(select count(*) from filtered),'limit',40,'offset',skip_,
  'counts',(select jsonb_build_object('active',count(*) filter(where status='active'),
   'expired',count(*) filter(where status='expired'),'clear',count(*) filter(where status='clear'),
   'unknown',count(*) filter(where status='unknown'),'history',count(last_seen_at)) from classified),
  'rows',coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'key',p.key,'name',p.name,'server',p.server,'alliance',p.alliance,'status',p.status,
    'observedAt',p.observed_at,'endsAt',p.ends_at,'history',coalesce(h.items,'[]'::jsonb),
    'historyTruncated',h.truncated)) order by p.ord)
   from page p cross join lateral (
    select count(*)>30 truncated,jsonb_agg(jsonb_build_object('firstSeenAt',first_seen_at,
     'lastSeenAt',last_seen_at,'endsAt',ends_at,'clearedAt',cleared_at,'revisedAt',revised_at)
     order by first_seen_at desc,ends_at desc) filter(where n<=30) items
    from (select r.*,row_number() over(order by first_seen_at desc,ends_at desc) n
     from reports r where r.uid=p.uid and r.server=p.server::int
     order by first_seen_at desc,ends_at desc limit 31) recent
   ) h),'[]'::jsonb)) into result;
 return result;
end $body$;
revoke all on function nova_evidence_private.chat_intelligence(jsonb) from public,anon,authenticated,service_role;

do $route$
declare
 src text:=pg_get_functiondef('public.nova_bounty_store(text,jsonb)'::regprocedure);
 marker text:=$m$if action='profile' and args->>'profileOperation'='overview-chat-bans' then$m$;
begin
 if has_function_privilege('anon','public.nova_bounty_store(text,jsonb)','execute') or
    has_function_privilege('authenticated','public.nova_bounty_store(text,jsonb)','execute') or
    cardinality(string_to_array(src,marker))<>2 then raise exception 'Review chat dispatcher';end if;
 if strpos(src,'nova_evidence_private.chat_intelligence(')=0 then
  execute replace(src,marker,$new$if action='profile' and args->>'profileOperation'='chat-intelligence' then
   return nova_evidence_private.chat_intelligence(args);
  end if;
  $new$||marker);
 end if;
end $route$;
do $legend$
declare d jsonb;entries jsonb;
begin
 select payload into strict d from nova_evidence_private.lw_field_legend where singleton for update;
 select jsonb_agg(case when f->>'path'='get.user.info.multi.uids[].chatBanTime' then
   f||jsonb_build_object('scout','Leadership → Chat Ban Intelligence, Overview → Recent bans, roster, All Players, Player Profile and Player history')
   else f end order by ord) into entries from jsonb_array_elements(d->'fields') with ordinality e(f,ord);
 if not exists(select 1 from jsonb_array_elements(entries) f where f->>'path'='get.user.info.multi.uids[].chatBanTime')
 then raise exception 'Apply the chat fields legend first';end if;
 update nova_evidence_private.lw_field_legend set payload=jsonb_set(d,'{fields}',entries),updated_at=clock_timestamp() where singleton;
end $legend$;
commit;
