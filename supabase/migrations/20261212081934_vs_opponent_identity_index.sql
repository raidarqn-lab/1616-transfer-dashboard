-- Match the exact identity expression and active-contact predicates used by
-- nova_evidence_private.vs_opponent_result. Multiple matches remain reviewable.
begin;
set local lock_timeout='2s';
set local statement_timeout='20s';
create index if not exists portal_vs_active_player_identity
 on transfer_private.portal_records ((coalesce(nullif(payload->>'sourceUid',''),key)))
 where kind='players'
   and coalesce(payload->>'deleted','false')<>'true'
   and nullif(payload->>'mergedInto','') is null;
commit;
