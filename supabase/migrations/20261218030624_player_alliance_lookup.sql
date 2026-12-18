set local lock_timeout = '2s';
set local statement_timeout = '18s';
-- Use the same normalization and deleted-player rule as the profile editor.
create index if not exists portal_roster_alliance_lookup_v1
 on transfer_private.portal_records (regexp_replace(lower(payload->>'alliance'),'[^[:alnum:]]','','g'))
 where kind='players' and coalesce(payload->>'deleted','false')<>'true';
