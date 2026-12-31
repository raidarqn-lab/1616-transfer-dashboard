-- Leadership observations only. No membership inference from a missing scan,
-- name, unlinked log, uncertain correction or first appearance.
create function nova_scout_private.server_moves_1616(
 since_ timestamptz, until_ timestamptz, player_filter text default null, event_filter text default null
) returns table(move_id text,player_key text,player_name text,before_tag text,after_tag text,observed timestamptz,source text)
language sql stable security invoker set search_path='' as $moves$
with candidates as materialized (
 select m.id,m.player_key,m.uid,m.seen,m.source,
   nova_evidence_private.move_tag(m.before_tag) old_tag,
   nova_evidence_private.move_tag(m.after_tag) new_tag
 from nova_evidence_private.player_alliance_log m
 where m.server='1616' and m.uncertain=false and m.before_tag is not null
  and m.seen between since_ and least(until_,statement_timestamp())
  and (player_filter is null or m.player_key=player_filter)
  and (event_filter is null or 'move-'||m.id=event_filter)
  and m.uid ~ '^[1-9][0-9]{5,19}$'
), labels as (
 -- Names and tags can change. Resolve both ends to distinct, unambiguous
 -- IDs using 1616 labels, tagged rosters and captured alliance boards.
 select lower(l.tag) tag,l.id from nova_scout_private.alliance_labels l
 union all
 select lower(s.roster_tag),s.alliance_id from nova_scout_private.score_snapshots s
 where s.server_id=1616 and s.period_type='roster' and s.metric='members' and s.roster_tag is not null
 union all
 select lower(a->>'tag'),a->>'uid'
 from nova_scout_private.score_snapshots s cross join lateral jsonb_array_elements(s.standings) a
 where s.server_id=1616 and s.period_type='server' and s.metric in ('alliance_power','alliance_kills')
), resolved as materialized (
 select tag,min(id) id from labels where id ~ '^[a-f0-9]{32}$'
 group by tag having count(distinct id)=1
), transitions as (
 select 'move-'||m.id event_id,m.player_key k,m.uid,m.old_tag,m.new_tag,m.seen,m.source origin
 from candidates m
 join resolved old_ on old_.tag=lower(m.old_tag)
 join resolved new_ on new_.tag=lower(m.new_tag) and new_.id<>old_.id
 -- The capture trigger can consult the last observation for the same UID
 -- across servers. Drop the transition if its origin was not verified here.
 left join lateral (
   select p.server,p.uncertain,p.after_tag from nova_evidence_private.player_alliance_log p
   where p.player_key=m.player_key and p.uid=m.uid and (p.seen,p.id)<(m.seen,m.id)
   order by p.seen desc nulls last,p.id desc limit 1
 ) prev on true
 where prev.uncertain is null or
  (not prev.uncertain and prev.server='1616' and lower(prev.after_tag)=lower(m.old_tag))
), imports as materialized (
 -- The season import saves every included player with a seasonRecord
 -- (even when null). Its separately approved departure rows omit that field.
 select i.digest,i.created_at,i.before_data,(i.result->>'departures')::int expected
 from nova_evidence_private.season_roster_imports i
 where i.created_at between since_ and least(until_,statement_timestamp())
  and (event_filter is null or event_filter like 'exit-%')
  and i.result->>'departures' ~ '^[1-9][0-9]{0,2}$'
  and jsonb_typeof(i.before_data)='array'
), removals as (
 select i.*,r.item,count(*) over(partition by i.digest) n,
   count(*) over(partition by i.digest,r.item->>'key') repeats
 from imports i cross join lateral jsonb_array_elements(i.before_data) r(item)
 where not r.item?'seasonRecord'
), evidence as (
 select * from transitions
 union all
 select 'exit-'||md5(jsonb_build_array(digest,item->>'key',item#>>'{payload,sourceUid}')::text),
  item->>'key',item#>>'{payload,sourceUid}','NvSP',null,created_at,'Season roster'
 from removals
 where n=expected and repeats=1 and item#>>'{payload,server}'='1616'
  and lower(item#>>'{payload,alliance}')='nvsp'
  and jsonb_typeof(item#>'{payload,sourceUid}')='string'
  and (player_filter is null or item->>'key'=player_filter)
)
select e.event_id,e.k,p.payload->>'name',e.old_tag,e.new_tag,e.seen,e.origin
from evidence e
cross join lateral (
 select r.payload from transfer_private.portal_records r
 join nova_evidence_private.owner_directory o on o.key=r.key and o.uid=e.uid and o.server='1616'
 where r.kind='players' and r.key=e.k and jsonb_typeof(r.payload->'sourceUid')='string'
   and nova_evidence_private.player_status(e.k,e.uid)='current'
 limit 1
) p
where (event_filter is null or e.event_id=event_filter)
order by e.seen desc,e.event_id desc
$moves$;
revoke all on function nova_scout_private.server_moves_1616(timestamptz,timestamptz,text,text)
 from public,anon,authenticated,service_role;

do $migration$
declare
 report regprocedure:='nova_scout_private.server_standings(jsonb)'::regprocedure;
 old_ text:=pg_get_functiondef(report);
 marker text:=' select jsonb_agg(id order by id) into servers_ from (';
begin
 if position('return nova_scout_private.directory_roster_1616(aid);' in old_)=0
   or position(marker in old_)=0 or position('server_moves' in old_)>0
   or position('h.status=''active''' in old_)=0
   or position('zone:=(args->>''server'')::integer;' in old_) not between 1 and position(marker in old_)
 then raise exception 'Review changed standings authorization'; end if;
 execute replace(old_,marker,$branch$
 if metric_='server_moves' then
  if zone<>1616 or args->'server' is distinct from '1616'::jsonb then return '{"allowed":false}';end if;
  return jsonb_build_object('allowed',true,'server',1616,'board','server_moves','asOf',statement_timestamp(),
   'results',(select coalesce(jsonb_agg(jsonb_build_object('moveId',m.move_id,'key',m.player_key,
    'name',m.player_name,'before',m.before_tag,'after',m.after_tag,'observed',m.observed,'source',m.source)
    order by m.observed desc,m.move_id desc),'[]'::jsonb)
    from (select * from nova_scout_private.server_moves_1616(statement_timestamp()-interval '14 days',statement_timestamp())
     order by observed desc,move_id desc limit 10) m));
 end if;
$branch$||marker);
end $migration$;
