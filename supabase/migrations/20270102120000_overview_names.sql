-- Extend only the staff-only server_moves branch. Keep the original authorization
-- and the response for older clients. Rollback: remove the names pair below.
set local lock_timeout='2s';
create index owner_changes_recent_scout on nova_evidence_private.owner_changes(seen desc,id desc)
 where origin in ('scout','scout-map','scout-profile') and order_revision is null;
do $migration$
declare
 src text:=pg_get_functiondef('nova_scout_private.server_standings(jsonb)'::regprocedure);
 marker text:=$marker$'board','server_moves','asOf',statement_timestamp(),$marker$;
begin
 if position(marker in src)=0 or position('h.status=''active''' in src) not between 1 and position(marker in src)
 or position('zone<>1616' in src) not between 1 and position(marker in src)
 or position('h.alliances' in src)=0 or position('owner_changes' in src)>0
 then raise exception 'Review server standings access'; end if;
 execute replace(src,marker,marker||$names$
   'names',(select coalesce(jsonb_agg(jsonb_build_object(
      'key',n.player_key,'before',n.before_name,'after',n.after_name,
      'tag',n.tag,'observed',n.seen) order by n.seen desc,n.id desc),'[]'::jsonb)
    from (
     select c.id,c.player_key,c.before_name,c.after_name,c.seen,
       nova_evidence_private.move_tag(r.payload->>'alliance') tag
     from nova_evidence_private.owner_changes c
     join transfer_private.portal_records r on r.kind='players' and r.key=c.player_key
       and r.payload->>'sourceUid'=c.uid and jsonb_typeof(r.payload->'sourceUid')='string'
     where c.origin in ('scout','scout-map','scout-profile') and c.order_revision is null
       and c.seen between statement_timestamp()-interval '14 days' and statement_timestamp()
       and c.uid ~ '^[1-9][0-9]{5,19}$'
       and btrim(c.before_name)<>btrim(c.after_name)
       and c.before_name ~ '[^[:space:]]' and c.after_name ~ '[^[:space:]]'
       and not exists(select from nova_evidence_private.owner_changes d
         where d.player_key=c.player_key and d.uid=c.uid and d.id<>c.id
         and date_trunc('milliseconds',d.seen)=date_trunc('milliseconds',c.seen))
       and exists(select from nova_evidence_private.owner_directory o
         where o.key=c.player_key and o.uid=c.uid and o.server='1616')
       and nova_evidence_private.player_status(c.player_key,c.uid)='current'
     order by c.seen desc,c.id desc limit 10
    ) n),
$names$);
end $migration$;
