-- Extend observation coverage, never access rights. Roll back by restoring
-- the three preceding function definitions after pausing cross-server writes.
-- Keep the unique UID watermark, including hidden withdrawals, intact.
begin;
set local lock_timeout='3s';
alter table nova_evidence_private.profile_genders
 drop constraint if exists profile_genders_server_check;
alter table nova_evidence_private.profile_genders
 add constraint profile_genders_server_check check(server ~ '^[1-9][0-9]{0,5}$');
-- Keep only one marker per UID across moves. A new server's withdrawal
-- replaces the old marker, rather than leaving a copy to resurface on return.
create unique index if not exists profile_gender_uid on nova_evidence_private.profile_genders(uid);

create or replace function nova_evidence_private.record_profile_gender(
 p_server text,p_uid text,p_gender integer,p_observed_at timestamptz
) returns text language plpgsql security definer set search_path='' as $record$
declare
 k text; zone_ text;
 g smallint:=case when p_gender in (0,1,2) then p_gender end;
 prior_ nova_evidence_private.profile_genders;
begin
 if (p_server ~ '^[1-9][0-9]{0,5}$' and p_uid ~ '^[1-9][0-9]{5,19}$' and p_gender in (0,1,2,3)
     and isfinite(p_observed_at) and p_observed_at<=clock_timestamp()) is not true then return 'invalid';end if;
 begin
  select key,case when jsonb_typeof(payload->'sourceUid')='string' then payload->>'server' end into strict k,zone_ from transfer_private.portal_records
   where kind='players' and payload->>'sourceUid'=p_uid
    and payload->>'deleted' is distinct from 'true' and payload->>'status' is distinct from 'deleted'
    and nullif(btrim(payload->>'mergedInto'),'') is null;
 exception when no_data_found or too_many_rows then return 'unmatched';end;
 if zone_ is distinct from p_server then return 'unmatched';end if;
 -- Insert or lock just this identity. A repeated value still advances the
 -- watermark. Same-time priority is hidden (3), then unspecified (0), then a visible selection.
 insert into nova_evidence_private.profile_genders(server,uid,player_key,gender,observed_at)
 values(p_server,p_uid,k,g,p_observed_at) on conflict(uid) do nothing;
 if found then return 'updated';end if;
 select * into strict prior_ from nova_evidence_private.profile_genders
  where uid=p_uid for update;
 if prior_.observed_at>p_observed_at then return 'stale';end if;
 if prior_.observed_at=p_observed_at then
  if prior_.player_key=k and prior_.server=p_server and prior_.gender is not distinct from g then return 'unchanged';end if;
  if prior_.gender is null or g in (1,2) then return 'stale';end if;
 end if;
 update nova_evidence_private.profile_genders set player_key=k,server=p_server,gender=g,observed_at=p_observed_at
  where uid=p_uid;
 return case when prior_.player_key=k and prior_.server=p_server and prior_.gender is not distinct from g
  then 'unchanged' else 'updated' end;
end $record$;

-- Join only keys already returned by the authorized reader. One set-based
-- lookup per page. Both key and current server/UID must still agree.
create or replace function nova_evidence_private.profile_gender_rows(items jsonb,scope_ jsonb)
returns jsonb language sql stable security invoker set search_path='' as $rows$
 select coalesce(jsonb_agg(case when g.player_key is not null
   then r.item||jsonb_build_object('profileGender',g.gender)
   when jsonb_typeof(r.item)='object' then r.item-'profileGender' else r.item end order by r.ord),'[]'::jsonb)
 from jsonb_array_elements(items) with ordinality r(item,ord)
 left join transfer_private.portal_records p on p.kind='players' and p.key=r.item->>'key'
  and jsonb_typeof(r.item->'key')='string' and not(r.item ? 'error') and r.item->>'ok' is distinct from 'false'
  and p.payload->>'deleted' is distinct from 'true' and p.payload->>'status' is distinct from 'deleted'
  and nullif(btrim(p.payload->>'mergedInto'),'') is null
  and (not (r.item ? 'sourceUid') or r.item->>'sourceUid'=p.payload->>'sourceUid')
  and (not (r.item ? 'server') or r.item->>'server'=p.payload->>'server')
  and jsonb_typeof(p.payload->'sourceUid')='string'
  and not exists(select from transfer_private.portal_records other
    where other.kind='players' and other.payload->>'sourceUid'=p.payload->>'sourceUid'
      and other.key<>p.key and other.payload->>'deleted' is distinct from 'true'
      and other.payload->>'status' is distinct from 'deleted'
      and nullif(btrim(other.payload->>'mergedInto'),'') is null offset 0)
  and (scope_='true'::jsonb or scope_ ? nullif(p.payload->>'alliance',''))
 left join nova_evidence_private.profile_genders g on g.player_key=p.key
  and g.server=p.payload->>'server' and g.uid=p.payload->>'sourceUid'
$rows$;
revoke all on function nova_evidence_private.record_profile_gender(text,text,integer,timestamptz),
 nova_evidence_private.profile_gender_rows(jsonb,jsonb) from public,anon,authenticated,service_role;

create or replace function nova_evidence_private.directory_profile_readings(items jsonb,actor text)
returns jsonb language plpgsql stable security invoker set search_path='' as $reader$
declare
 rows_ jsonb;
begin
 if jsonb_typeof(items) is distinct from 'array' then return items;end if;
 if jsonb_array_length(items) not between 1 and 100 then return items;end if;
 -- Use the same active leadership gate as player_intel, including other
 -- alliances visible to that leader. Never reuse user-editable data.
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
  select r.ord,p.payload->>'sourceUid' uid,(p.payload->>'server')::integer zone
  from page r
  join transfer_private.portal_records p on p.kind='players' and p.key=r.item->>'key'
  where jsonb_typeof(r.item->'key')='string' and not(r.item ? 'error') and r.item->>'ok' is distinct from 'false'
    and p.payload->>'server' ~ '^[1-9][0-9]{0,5}$' and r.item->>'server'=p.payload->>'server'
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
  -- One indexed lookup per distinct server on the already paginated page.
  select zones.zone,s.standings,s.observed_at,s.device_id
  from (select distinct zone from matched) zones cross join lateral (
   select standings,observed_at,device_id from nova_scout_private.score_snapshots
   where server_id=zones.zone and metric='thp' and period_type='server' and alliance_id is null
    and observed_at<=statement_timestamp()
   order by observed_at desc,received_at desc,fingerprint desc limit 1
  ) s
 ), thp as (
  select b.zone,entry->>'uid' uid,min(entry->>'score')::bigint value,b.observed_at
  from board b join nova_scout_private.devices d on d.id=b.device_id and d.enabled
   join nova_scout_private.stats_publishers g on g.device_id=b.device_id and g.enabled
   cross join lateral jsonb_array_elements(case when jsonb_typeof(b.standings)='array'
    then case when jsonb_array_length(b.standings)<=100 then b.standings end end) entry
  group by b.zone,entry->>'uid',b.observed_at
  having count(*)=1 and bool_and(jsonb_typeof(entry->'uid')='string'
    and jsonb_typeof(entry->'score')='number' and entry->>'score' ~ '^(0|[1-9][0-9]{0,11})$')
 ), recent as materialized (
  -- Fetch at most eight full observations per visible identity by profile_recent
  -- before expanding fields. Absent readings remain absent.
  select m.ord,m.zone,s.observed_at,s.received_at,s.fingerprint,s.stats
  from matched m cross join lateral (
   select p.observed_at,p.received_at,p.fingerprint,p.stats,p.device_id
   from nova_scout_private.profile_readings p
   where p.server=m.zone and p.uid=m.uid and p.observed_at<=statement_timestamp()
   order by p.observed_at desc,p.received_at desc,p.fingerprint desc limit 8
  ) s
  join nova_scout_private.devices d on d.id=s.device_id and d.enabled
  join nova_scout_private.stats_publishers g on g.device_id=s.device_id and g.enabled
 ), readings as (
  select m.ord,m.zone,'thp' field,t.value,t.observed_at from matched m join thp t on t.uid=m.uid and t.zone=m.zone
  union all
  (select distinct on(r.ord,f.field) r.ord,r.zone,f.field,(r.stats->>f.key_)::bigint,r.observed_at
   from recent r cross join (values ('gamePower','power'),('kills','kills'),('professionLevel','professionLevel'),('hq','hq')) f(field,key_)
   where jsonb_typeof(r.stats->f.key_)='number' and r.stats->>f.key_ ~
    case f.field when 'kills' then '^(0|[1-9][0-9]{0,11})$' when 'gamePower' then '^[1-9][0-9]{0,11}$'
      else '^([1-9][0-9]?|100)$' end
   order by r.ord,f.field,r.observed_at desc,r.received_at desc,r.fingerprint desc)
 ), assembled as (
  select ord,jsonb_object_agg(field,jsonb_build_object('value',value,'observedAt',observed_at,'server',zone)) data
  from readings group by ord
 )
 select jsonb_agg(case when a.data is null then p.item
   else p.item||jsonb_build_object('profileReadings',a.data) end order by p.ord)
 into rows_ from page p left join assembled a using(ord);
 return rows_;
end $reader$;
revoke all on function nova_evidence_private.directory_profile_readings(jsonb,text)
 from public,anon,authenticated,service_role;

commit;
