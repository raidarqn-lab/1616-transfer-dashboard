-- The planner otherwise estimates very few unmerged players and can scan
-- the entire VS identity index twice per member instead of seeking by UID.
set local lock_timeout = '2s';
set local statement_timeout = '90s';
create statistics if not exists transfer_private.portal_unmerged_stats_v1
 on (nullif(payload->>'mergedInto','')) from transfer_private.portal_records;
create statistics if not exists transfer_private.portal_uid_stats_v1
 on (payload->>'sourceUid') from transfer_private.portal_records;
analyze transfer_private.portal_records;
