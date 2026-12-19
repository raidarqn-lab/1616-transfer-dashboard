# Player photo history

Applying the SQL, deploying the function, starting the archive and publishing the UI are separate operations. No production action is part of the test suite.

## What gets saved

The LWServers snapshot presently provides one game CDN address in `avatarUrl`. The archive records changes to that field on an active, UID-linked player record. Slot 1 represents that feed. Slots 2 through 4 are reserved for a future source that actually supplies those pictures. No album slots are inferred. A picture used between refreshes, or an image replaced in place at an unchanged URL, can go undetected.

Each period has its own timeline entry. A return to an earlier address reuses the private object for that UID and URL. Neither the four thumbnails in the profile nor the number of in-game slots limits the history. The viewer labels portal observation and replacement dates in UTC. Missing historical identity fields and dates remain blank. Old addresses may already be gone or point to different bytes. A copy captures what the game CDN returned when the worker reached it.

The bootstrap reads the active player record and recognized LWServers before/after entries only. It excludes team uploads, Discord, unrelated accounts, inactive profiles and records without a numeric game UID. The database stores existing links even if no file can be fetched. Private objects persist after replacement. No automatic purge is configured. Deleting or merging a profile closes its public-facing history within the hubs and leaves the archive in private storage. Ensure retention and storage usage suit the intended deployment.

## Review and staging

1. Use a disposable Supabase project with the same profile dispatcher and no real player data. Compare the dispatcher to the current authorized profile implementation. The migration checks the existing grants and final return statement. It preserves the existing profile and roster read paths. Apply only `supabase/migrations/20261219072456_player_photo_history.sql` in a transaction-aware runner. Keep `nova_photos_private` out of API-exposed schemas.
2. In Storage create **private** bucket `nova-player-photos`, with a 2 MiB file limit and JPEG, PNG and WebP allowed. Confirm other bucket policies do not confer access. No browser upload or read policy is required.
3. The database issues one-use UUID tickets that expire after 90 seconds. The function expects the injected default `SUPABASE_SECRET_KEYS` key. Keep secrets out of this repository and public clients.
4. Deploy `supabase/functions/player-photos/index.ts` and its local module as `player-photos` with gateway JWT verification disabled. This portal uses the existing `nova-bounty` token verification, including manual logins. The browser route requires an allowed portal origin and its existing portal token. Only the authenticated staff identity and a successful authorized read for that exact key can unlock the history. The worker accepts only originless POSTs carrying a fresh ticket. The browser never selects object paths.
5. Point the staging build's existing bounty connection at the same staging project. Exercise a single synthetic player, including a switch back to an old photo. Verify active leadership, revoked staff, members, support preview, missing links, manual photos, both themes and mobile sizing. Verify a Storage copy still loads with the original blocked, and direct unsigned reads fail. The capture triggers do no network work.
6. Run the bootstrap below and enable the schedule only on the intended project. Review storage and queue counts after a small pilot. Publish the portal files together after validating the read and archive paths. If a profile has only its current photo the portrait opens the viewer without adding an empty history strip.

## Bootstrap and processing

Run as the database owner. The first call imports up to 250 records. Restarting from the beginning skips seeded keys. For the complete import run the second block at top level with autocommit enabled. Each page releases row locks before the next page.

```sql
select nova_photos_private.backfill('',250);
```

```sql
do $seed$
declare cursor_ text:='';
begin
 loop
  cursor_:=nova_photos_private.backfill(cursor_,250);
  commit;
  exit when cursor_ is null;
 end loop;
end $seed$;
```

Use Supabase Cron and pg_net for the worker. Set the endpoint below to the correct project. Only jobs with a due asset make HTTP calls. Each invocation takes up to 12 objects with three concurrent transfers. The initial import can take more than a day. Failed downloads remain in the timeline. The worker makes up to five reported attempts with increasing delay. A timed-out lease is reclaimable and late receipts cannot overwrite a newer result.

```sql
select cron.schedule('nova-player-photos','* * * * *',$job$
 select nova_photos_private.dispatch('https://PROJECT.supabase.co/functions/v1/player-photos');
$job$);
```

Monitor counts without logging photo URLs or account data.

```sql
select count(*) as periods,count(distinct player_key) as profiles from nova_photos_private.timeline;
select count(*) filter(where archived_at is not null) as saved,
 count(*) filter(where due is not null) as pending,
 count(*) filter(where due is null and archived_at is null) as failed
from nova_photos_private.assets;
select failure,count(*) from nova_photos_private.assets where failure is not null group by failure;
```

For a rollout pause, unschedule `nova-player-photos` and revert the frontend release. Disable the photo function to stop issuing signed links. Existing signed links expire in 15 minutes. Keep the bucket private and preserve timeline data. If a capture trigger interferes with writes, disable only `photo_insert` and `photo_update` on `transfer_private.portal_records` and reconcile missed changes before restarting. The feature does not change permissions on historical URLs already embedded in existing transfer audit records.

## Local verification

Run from the checkout root. The Postgres test uses PGlite 0.3.14 and accepts an absolute ESM entry point through `PGLITE_MODULE`. The browser test accepts `PLAYWRIGHT_MODULE`, `CHROME_BIN` and an optional `PHOTO_PREVIEW` output prefix. All browser routes are intercepted. No real game photos are required.

```sh
node --test tests/player-photos.test.mjs tests/hub-loading.test.mjs tests/portal-theme.test.mjs tests/hub-i18n.test.mjs
node tests/player-photos-postgres.mjs
node tests/player-photos-browser.cjs
node deployment/portal-language-audit.mjs
node deployment/portal-theme-audit.mjs
```
