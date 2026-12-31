-- Only called from the existing authorized Server 1616 members branch.
-- Resolve the two latest distinct captures together. Never export raw Scout IDs.
create function nova_scout_private.directory_roster_1616(aid text)
returns jsonb language sql stable security invoker set search_path='' as $roster$
with latest as materialized (
 select observed_at,standings from nova_scout_private.score_snapshots
 where server_id=1616 and period_type='roster' and metric='members' and alliance_id=aid
 order by observed_at desc,received_at desc,fingerprint desc limit 1
), prior as materialized (
 select observed_at,standings from nova_scout_private.score_snapshots
 where server_id=1616 and period_type='roster' and metric='members' and alliance_id=aid
 and observed_at<(select observed_at from latest)
 order by observed_at desc,received_at desc,fingerprint desc limit 1
), captures as (
 select true current_list,standings from latest
 union all select false,standings from prior
), entries as materialized (
 select current_list,case when jsonb_typeof(item->'uid')='string' then item->>'uid' end uid,item
 from captures cross join lateral jsonb_array_elements(standings) item
), identities as materialized (
 select distinct uid from entries where uid ~ '^[1-9][0-9]{5,19}$'
), links as materialized (
 select u.uid,verified.key,verified.thp from identities u
 cross join lateral (
   -- This view excludes duplicate, merged, retired and deleted owners.
   -- Same units and precedence as Player Profile. Shared power is THP
   -- in millions. The raw Scout field, where present, is in whole units.
   select o.key,case
     when p.payload->>'power' ~ '^[0-9]{1,6}([.][0-9]{1,12})?$'
       then round((p.payload->>'power')::numeric*1000000)::bigint
     when p.payload->>'heroPowerRaw' ~ '^[0-9]{1,12}$'
       then (p.payload->>'heroPowerRaw')::bigint end thp
   from nova_evidence_private.owner_directory o
   join transfer_private.portal_records p on p.kind='players' and p.key=o.key
   where o.uid=u.uid and o.server='1616' and jsonb_typeof(p.payload->'sourceUid')='string'
    and nova_evidence_private.player_status(o.key,u.uid)='current'
   limit 1
 ) verified
), projected as (
 select a.current_list,(a.item->>'rank')::int position_,
 jsonb_strip_nulls(jsonb_build_object(
   'rank',a.item->'rank','name',a.item->'name','score',a.item->'score','role',a.item->'role',
   'hq',a.item->'hq','kills',a.item->'kills','professionType',a.item->'professionType',
   'professionLevel',a.item->'professionLevel','key',l.key,'thp',case when a.current_list then l.thp end,
   'previousRole',b.item->'role','previousRank',b.item->'rank','previousScore',b.item->'score'
 )) row_
 from entries a left join entries b on a.current_list and not b.current_list and a.uid=b.uid
 left join links l on l.uid=a.uid
)
select jsonb_build_object('allowed',true,'server',1616,'board','members','allianceId',aid,
 'observedAt',(select observed_at from latest),'previousAt',(select observed_at from prior),
 'results',coalesce(jsonb_agg(row_ order by position_) filter(where current_list),'[]'::jsonb),
 'priorResults',coalesce(jsonb_agg(row_ order by position_) filter(where not current_list),'[]'::jsonb))
from projected
$roster$;
revoke all on function nova_scout_private.directory_roster_1616(text) from public,anon,authenticated,service_role;

do $migration$
declare
 report regprocedure:='nova_scout_private.server_standings(jsonb)'::regprocedure;
 old_ text:=pg_get_functiondef(report);
 marker text:='if metric_=''members'' then';
begin
 if (select md5(prosrc) from pg_proc where oid=report)<>'b7be3441fe63c2a3ae3b2cee31c289eb'
    or position(marker in old_)=0 then raise exception 'Review updated standings reader';end if;
 execute replace(old_,marker,marker||$branch$
  if zone=1616 and args->'linkProfiles'='true'::jsonb and aid is not null and args->>'capturedAt' is null then
   return nova_scout_private.directory_roster_1616(aid);
  end if;$branch$);
end $migration$;
