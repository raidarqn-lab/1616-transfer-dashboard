-- Keep the manifest lookup on portal_player_uid for distinct participants only.
-- OFFSET 0 prevents flattening the lateral subquery into a full directory scan.
begin;
set local lock_timeout='2s';
set local statement_timeout='10s';
select pg_advisory_xact_lock(1616,2727);
do $patch$
declare
 src text:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 old_join text:=$old$from wanted u join transfer_private.portal_records pr on pr.kind='players' and pr.payload->>'sourceUid'=u.uid$old$;
 new_join text:=$new$from wanted u cross join lateral (
      select rec_player.key,rec_player.payload from transfer_private.portal_records rec_player
      where rec_player.kind='players' and rec_player.payload->>'sourceUid'=u.uid
      offset 0
    ) pr$new$;
begin
 if position(new_join in src)>0 then return;end if;
 if position('-- alliance-passenger-manifest-v1' in src)=0
    or position('if not can_edit then' in split_part(src,'-- alliance-passenger-manifest-v1',2))=0
    or position(old_join in split_part(src,'-- alliance-passenger-manifest-v1',2))=0
    or (length(src)-length(replace(src,old_join,'')))/length(old_join)<>1
    or to_regclass('transfer_private.portal_player_uid') is null
 then raise exception 'Review manifest version and player UID index';end if;
 execute replace(src,old_join,new_join);
end $patch$;
commit;
