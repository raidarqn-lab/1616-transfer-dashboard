# NOVA daily VS sync

## Live Scout scores in Alliance Hub

Open VS for the current server week. The page checks for changes every two minutes while visible. Use Refresh scores for an immediate check or clear Every 2 min to pause. Scout shows the observation times and player counts for today and the week separately. These counts cover the whole capture before search filters. The Hub cannot update a score until Scout receives another observation.

Live values fill gaps by player ID for active NvSP members. Zero is a score. A dash means no score is available. Existing entries and excused periods take priority. The daily display resets at 02:00 UTC. Weekly figures can continue across daily resets through Saturday. Live daily scores use the selected plan’s limits. Use the + on an over or under score to protect the player for that day. Select the checkmark to undo. Protection follows the player and date when a later score arrives. Live figures remain outside confirmed performance summaries, automatic penalties, awards and member reports.

The staff-only status read uses the latest accepted day and week from enabled publishers. To roll back, restore the previous page assets and apply tests/vs-scout-rollback.sql after checking the function guard. No scores need rewriting.

## Weekly opponent check

RC7 includes only the opposing alliance tag in `context.vs_opponent_tag` on automatic NvSP day submissions. The tracker verifies the two halves of the same captured ranking before sending. It does not derive a server from player IDs or send opposing players. The tag is an observation, never authority to overwrite a matchup.

Apply `20261221170500_vs_opponent_warning.sql` after the original sync migration. The existing staff-only status read adds `observedOpponent` from the last applied tagged sync in the selected server week. Untagged uploads do not clear it. Older weeks, rejected and stale submissions are excluded. The Hub compares that tag to the loaded opponent after either response arrives. It ignores case and shows a warning when both are known and differ. A leader must verify both tag and server before changing the weekly opponent. Equal tags cannot detect a server-only difference.

The migration checks the existing function body and grants before changing only the status read. To roll back, restore the original `vs_sync_status` definition from `20261219204749_nvsp_vs_sync.sql`. The client tolerates a missing field.

The browser reads published NvSP scores through its existing Hub session. The Windows tracker sends only its own NvSP daily VS list after the operator enables background capture and VS sync. No game requests, opponent uploads, separate service or browser upload credentials are needed.

## Review and rollout

1. Verify the destination is Nova Staging first. Compare the installed definitions of `public.data_inbox_upload(text,jsonb)`, `public.nova_hub_store(text,jsonb)`, `nova_evidence_private.inbox_publish_auto(uuid)` and `nova_evidence_private.inbox_publish_scores(uuid)` with the tested paths. Check the existing 1,000-list rolling limit, NvSP mapping, the private dispatcher grants and the VS day boundary at 02:00 UTC. Keep the current definitions for rollback.
2. Apply [the migration](supabase/migrations/20261219204749_nvsp_vs_sync.sql) on staging. It guards both edits and runs in a transaction. If a guard fails, inspect the installed function and reconcile it before continuing. Only the existing service-side dispatcher should provide the authenticated staff email.
3. Exercise the staging upload RPC using a staging-only test identity, personal staging key and synthetic records. The distributed Windows client is pinned to the existing Hub and is unsuitable for staging credentials. Test a new list, a rank swap, an identical replay, an older arrival and simultaneous submitters. Confirm a patch without the latest revision is refused. Revoke the test key and check that uploads stop.
4. Verify the deployed gateway forwards `hub-content-list` with `kind: "vs-sync-status"` and the selected Monday in `week` to the private Hub dispatcher. If the gateway has a separate allowlist, include this read after staff authentication. Check an NvSP R4 or master can see timestamps, a different alliance cannot, and the score grid agrees with the imported records. Verify unknown players produce a partial receipt.
5. After staging acceptance, apply the reviewed SQL on the intended Nova production project before publishing the web changes from main. Start with one tracker. Check volume, query duration, failed imports, remaining key capacity and database growth. A fresh check in the browser says nothing about new game traffic. No connected or live status is inferred.
6. To stop, turn off both opt-ins. For a database rollback, restore the two original dispatchers before removing the two private helper functions. Leave the existing inbox, scores and upload keys intact.

## Compatibility and failure cases

- The existing RPC still accepts ordinary manual uploads. An optional single item adds `vsSync` with a server date and a base revision. A full update carries `payload`. A patch carries `snapshot`, so an older deployment cannot silently treat a patch as a complete list. Each patch contains the latest totals and ranks for all changed players.
- The server serializes against the existing daily score lock and validates the previous batch's latest receipt. Exact retries of the most recent successfully applied request from the same key can recover the receipt. A conflict causes a new full comparison. Stale submissions are discarded. The game date for sync entries comes from the actual VS day, including the first observation after reset.
- The sync path pauses once 800 recent inbox rows are reached for that key. The regular limit is 1,000 over a rolling 24 hours. The client's local attempt count includes unsuccessful tries. Other devices can also consume the allowance.
- Older servers can accept complete changed lists. The tracker keeps sending full changed lists until it receives a revision. The Hub falls back to refreshing through the normal roster read if timestamp metadata is unavailable. The browser's two-minute timer runs only when enabled in the visible VS view. Manual refresh always reads scores again. The automatic trigger tracks NOVA imports. Other edits may require manual refresh.
- The latest observation, import and browser check are shown separately in the viewer's time zone. The last observation shown is the one associated with an import. Unchanged observations stay on the PC. A partial import is marked explicitly.

## Local verification

Run `node tests/vs-sync-postgres.mjs` with PGlite installed or set `PGLITE_MODULE` to its module URL. Run `node tests/vs-standings-browser.cjs` with Playwright and Chromium available. The SQL test uses temporary tables and the repository's upload and score functions. The browser test uses fictional fixtures, intercepts every request and advances the browser clock. Neither verifies a production deployment.
