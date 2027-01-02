-- Walk recent observations first and check current status only for matching profiles.
do $migration$
declare
 src text:=pg_get_functiondef('nova_scout_private.server_standings(jsonb)'::regprocedure);
 prior text:=$prior$ c.id,c.player_key,c.before_name,c.after_name,c.seen,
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
    $prior$;
begin
 if position(prior in src)=0 then raise exception 'Review names projection'; end if;
 execute replace(src,prior,$fast$ c.id,c.player_key,c.before_name,c.after_name,c.seen,
       nova_evidence_private.move_tag(r.payload->>'alliance') tag
     from nova_evidence_private.owner_changes c
     join lateral (select payload from transfer_private.portal_records r where r.kind='players' and r.key=c.player_key
       and r.payload->>'sourceUid'=c.uid and jsonb_typeof(r.payload->'sourceUid')='string' and nova_evidence_private.player_status(r.key,c.uid)='current' limit 1) r on true
     where c.origin in ('scout','scout-map','scout-profile') and c.order_revision is null
       and c.seen between statement_timestamp()-interval '14 days' and statement_timestamp()
       and c.uid ~ '^[1-9][0-9]{5,19}$'
       and btrim(c.before_name)<>btrim(c.after_name)
       and c.before_name ~ '[^[:space:]]' and c.after_name ~ '[^[:space:]]'
       and not exists(select from nova_evidence_private.owner_changes d
         where d.player_key=c.player_key and d.uid=c.uid and d.id<>c.id
         and date_trunc('milliseconds',d.seen)=date_trunc('milliseconds',c.seen))
       and (select true from nova_evidence_private.owner_directory o
         where o.key=c.player_key and o.uid=c.uid and o.server='1616' limit 1)
     order by c.seen desc,c.id desc limit 10
    $fast$);
end $migration$;
