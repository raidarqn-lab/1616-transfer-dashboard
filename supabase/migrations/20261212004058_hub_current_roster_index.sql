-- Current-member reads otherwise evaluate the membership predicate for every player.
-- Reuses the existing immutable predicate; no authorization or roster logic changes.
-- If is_current_nvsp changes in a future migration, rebuild this partial index there.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
create index if not exists portal_current_nvsp_name
 on transfer_private.portal_records (lower(payload->>'name'),key)
 where kind='players' and nova_evidence_private.is_current_nvsp(payload);
commit;
