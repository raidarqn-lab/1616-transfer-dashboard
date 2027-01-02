-- The caller checks active NvSP leadership and server before dispatch.
-- Keep the historical observation separate from the last known map position.
create function nova_scout_private.name_history_1616(args jsonb) returns jsonb
language plpgsql stable security invoker set search_path='' as $report$
declare
 q text:=lower(btrim(coalesce(args->>'query','')));
 team text:=lower(btrim(coalesce(args->>'tag','')));
 direction int:=case when args->>'sort'='oldest' then 1 else -1 end;
 since_ text:=nullif(args->>'from','');
 through_ text:=nullif(args->>'to','');
 lo timestamptz; hi timestamptz;
 token text:=nullif(args->>'cursor','');
 ceiling_ bigint; anchor bigint; position_ numeric;
 result jsonb;
begin
 if length(q)>150 or length(team)>100 or coalesce(args->>'sort','newest') not in ('newest','oldest')
    or since_ !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or through_ !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or since_>through_ or token !~ '^[0-9]{1,18}:[0-9]{1,18}$'
 then return '{"allowed":false}'; end if;
 lo:=(since_::date+time '02:00') at time zone 'UTC';
 hi:=((through_::date+1)+time '02:00') at time zone 'UTC';
 if token is null then
  select max(id) into ceiling_ from nova_evidence_private.owner_changes;
 else
  ceiling_:=split_part(token,':',1)::bigint;
  anchor:=split_part(token,':',2)::bigint;
  select case when isfinite(seen) then direction*extract(epoch from seen) else 'Infinity'::numeric end
    into position_ from nova_evidence_private.owner_changes where id=anchor and id<=ceiling_;
  if not found then return '{"allowed":false}'; end if;
 end if;
 with candidates as (
  select c.id,c.uid,c.player_key,c.before_name,c.after_name,c.origin,
   case when isfinite(c.seen) then c.seen end observed,
   case when isfinite(c.seen) then direction*extract(epoch from c.seen) else 'Infinity'::numeric end pos
  from nova_evidence_private.owner_changes c
  where c.id<=ceiling_ and c.origin in ('scout','scout-map','scout-profile','history','directory','confirmed-pair')
    and c.uid ~ '^[1-9][0-9]{5,19}$'
    and c.seen<=statement_timestamp() and (isfinite(c.seen) or c.origin not like 'scout%')
    and (lo is null or c.seen>=lo) and (hi is null or (isfinite(c.seen) and c.seen<hi))
    and btrim(c.before_name)<>btrim(c.after_name)
    and c.before_name ~ '[^[:space:]]' and c.after_name ~ '[^[:space:]]'
    and (q='' or strpos(lower(c.before_name),q)>0 or strpos(lower(c.after_name),q)>0)
 ), page as materialized (
  select c.*,nova_evidence_private.move_tag(r.payload->>'alliance') tag
  from candidates c
  join transfer_private.portal_records r on r.kind='players' and r.key=c.player_key
    and r.payload->>'sourceUid'=c.uid and jsonb_typeof(r.payload->'sourceUid')='string'
  where (anchor is null or (c.pos,c.id*direction)>(position_,anchor*direction))
    and (team='' or lower(nova_evidence_private.move_tag(r.payload->>'alliance'))=team)
    and exists(select from nova_evidence_private.owner_directory o
      where o.key=c.player_key and o.uid=c.uid and o.server='1616')
  order by c.pos,c.id*direction limit 51
 ), visible as (
  select * from page order by pos,id*direction limit 50
 )
 select jsonb_build_object('allowed',true,'server',1616,'board','server_names','asOf',statement_timestamp(),
  'next',case when (select count(*) from page)>50 then
    ceiling_::text||':'||(select id::text from visible order by pos desc,id*direction desc limit 1) end,
  'results',coalesce(jsonb_agg(jsonb_build_object(
    'id',v.id::text,'key',v.player_key,'before',v.before_name,'after',v.after_name,
    'source',case when v.origin like 'scout%' then 'scout' else 'history' end,
    'observed',v.observed,'tag',v.tag,'location',case when d.enabled and s.x between 0 and 999
       and s.y between 0 and 999 and s.stamp between 1 and extract(epoch from statement_timestamp())*1000000
       and nova_evidence_private.player_status(v.player_key,v.uid)='current'
      then jsonb_build_object('x',s.x,'y',s.y,'observed',to_timestamp(s.stamp/1000000.0)) end)
    order by v.pos,v.id*direction),'[]'::jsonb)) into result
 from visible v
 left join lateral (
   select t.x,t.y,t.device_id,coalesce(t.last_seen_us,t.observed_us) stamp
   from nova_scout_private.sightings t where t.uid=v.uid and t.server=1616
   order by coalesce(t.last_seen_us,t.observed_us) desc,t.observed_us desc,t.x desc,t.y desc limit 1
 ) s on true
 left join nova_scout_private.devices d on d.id=s.device_id;
 return result;
exception when datetime_field_overflow or invalid_datetime_format then return '{"allowed":false}';
end $report$;
revoke all on function nova_scout_private.name_history_1616(jsonb) from public,anon,authenticated,service_role;

do $migration$
declare
 src text:=pg_get_functiondef('nova_scout_private.server_standings(jsonb)'::regprocedure);
 marker text:=$m$ if metric_='server_moves' then$m$;
begin
 if position(marker in src)=0 or position('h.status=''active''' in src) not between 1 and position(marker in src)
   or position('h.alliances' in src) not between 1 and position(marker in src)
   or position('server_names' in src)>0 then raise exception 'Review server standings authorization'; end if;
 execute replace(src,marker,$branch$
 if metric_='server_names' then
  if zone<>1616 or args->'server' is distinct from '1616'::jsonb then return '{"allowed":false}'; end if;
  return nova_scout_private.name_history_1616(args);
 end if;
$branch$||marker);
end $migration$;
