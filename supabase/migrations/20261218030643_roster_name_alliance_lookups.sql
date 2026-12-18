-- Refresh checks both active and archived names when a UID is new or
-- ambiguous. A name match is only a reason to review, never an ID match.
set local lock_timeout = '2s';
set local statement_timeout = '18s';
create index if not exists portal_roster_trimmed_name_v1
 on transfer_private.portal_records (lower(trim(payload->>'name')))
 where kind='players';
