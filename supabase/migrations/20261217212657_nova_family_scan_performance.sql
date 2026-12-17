-- Bound the every-minute Nova Family scan to the roster and approved links.
-- Preserve the existing filters, return shapes and private function grants.
begin;
set local lock_timeout='5s';

-- Select the three alliances through portal_player_server before checking
-- individual profiles. Otherwise a partial index on active players can
-- lead to expanding every player JSON document on every server.
create or replace function nova_evidence_private.family_players() returns jsonb
language sql stable set search_path='' as $$
 with roster as materialized (
   select key, revision, payload from transfer_private.portal_records
   where kind='players' and payload->>'server'='1616' and payload->>'alliance' in ('NvSP','WaE','BaDa')
 )
 select coalesce(jsonb_agg(jsonb_build_object('key',p.key,'name',payload->>'name','uid',payload->>'sourceUid',
 'server',payload->>'server','alliance',payload->>'alliance','rank',payload->>'allianceRank',
 'lang',payload->>'preferredLanguage','handle',d.username,
 'aliases',case when jsonb_typeof(payload->'aliases')='array' then payload->'aliases' else '[]'::jsonb end,
 'version',p.revision::text) order by lower(payload->>'name')),'[]')
 from roster p left join nova_evidence_private.passport_discord d on d.player_key=p.key
 where coalesce(payload->>'deleted','false')<>'true' and coalesce(payload->>'status','')<>'deleted'
 and nullif(payload->>'mergedInto','') is null and nullif(trim(payload->>'name'),'') is not null
$$;

-- The primary key (kind, key) is unique. Fetch each approved player once
-- before evaluating the departure conditions to avoid a global sort.
create or replace function nova_evidence_private.family_departures() returns jsonb
language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('key',p.key,'version',p.revision::text,'departed',true,
   'alliance',payload->>'alliance','server',payload->>'server')),'[]')
 from nova_evidence_private.family_accounts f
 cross join lateral (
   select r.key, r.revision, r.payload from transfer_private.portal_records r
   where r.kind='players' and r.key=f.player_key limit 1
 ) p
 where f.state='approved' and payload->>'server' ~ '^[0-9]{3,5}$'
  and coalesce(payload->>'deleted','false')<>'true' and coalesce(payload->>'status','')<>'deleted'
  and nullif(payload->>'mergedInto','') is null
  and (payload->>'server'<>'1616' or (payload->>'alliance' ~ '^[A-Za-z0-9]{2,6}$'
   and lower(payload->>'alliance') not in ('nvsp','wae','bada','none','n/a','null','other')))
$$;

revoke all on function nova_evidence_private.family_players(),
 nova_evidence_private.family_departures() from public,anon,authenticated;
commit;
