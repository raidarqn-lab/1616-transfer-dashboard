# Shared Passport statistics

Apply `supabase/migrations/20261210233050_passport_shared_player_stats.sql` after `backend/leader-passport-editing.sql`, then publish this portal and the matching `nova-sapphire` member-site change. No Edge Function redeploy is needed: the existing save actions already forward the data object. New form inputs are gated by `sharedStatsSupported`.

The shared fields are `power` (THP in millions), `profession` (numeric profession level), `kills`, and `hqLevel`. Passport `totalHeroPower` uses whole points and `professionLevel` is separate from the Engineer/War Leader `profession` choice. Member and R4 saves update the shared fields in the same transaction. Other player-record writers refresh the current Passport and realtime event, increment its revision, and append a historical snapshot. Previously opened forms receive a revision conflict. The Win Win trigger skips updates whose Engineer/War Leader eligibility is unchanged, avoiding repeated full-roster scans during reconciliation and statistic edits; skill, profession-type and membership changes still recalculate pairs.

The one-time reconciliation uses submitted THP for current NvSP members, carries existing profession level/kills/HQ into their Passport, and leaves older snapshots unchanged. Preflight found 97 submitted Passports, 94 THP mismatches, and no existing values for the three new Passport fields. No Passport is created for members without a submission. Only affected statistics and their metadata are retained in the private, RLS-enabled `passport_stat_reconciliations` table.

## When Scout readings reach the directory

Scout records each field at the time of observation. The Hub can show a new reading in **Overview** before the directory and Passport reflect it. For example, check the time beside **Kills** and compare the **Directory** value if one appears. **Scout profile → Refresh** checks saved observations. To see the updated directory record, finish any edits and reopen the player.

Each minute the Hub checks up to 80 queued player IDs, giving priority to new readings and changes to player records. It finishes the current player before yielding if the write phase reaches 1.25 seconds. Remaining changes wait for a later pass. Every 12 hours the Hub queues a broader check in small batches. A match still requires a unique active player ID and the correct server. Missing readings leave existing values in place.

## Verification

- Run the Passport workflow's JavaScript and four PGlite suites.
- The shared-stat suite covers both save directions, full-unit THP accuracy, zero and null values, old clients, optimistic revisions, realtime consistency, idempotent reconciliation, unchanged history, and denied direct function execution.
- Set `LIVE_INTAKE_SQL` to an independently retrieved current handler definition to rehearse the fail-closed function patch against deployed code using fictional records.
- After release, compare the four root values against `shared_passport_stats(payload)` for all submitted current NvSP members, check both forms, and confirm Pages deployments succeeded.

## Recovery

The migration aborts atomically if the deployed handler differs from its expected anchors. Reapplying it does not repeat the data reconciliation. For a frontend regression, revert the frontend PRs while keeping the backward-compatible database patch. Database recovery requires a targeted corrective migration: lock portal control before player rows, inspect `before_stats`/`after_stats`, restore only affected fields whose current values still match the reconciliation, and publish a fresh revision and snapshot. Do not overwrite newer member updates or delete historical snapshots. The pre-deployment handler definition is retained in the operator's local deployment backups; do not replace it blindly if other backend changes have since been applied.

## Main and alternate accounts

Open a player’s Overview and choose Add alt. For an editable Passport, select whether the current player is the main or an alt. Enter the other account’s name and server. Its player ID is optional. Save Passport and check the entry in Planning & Alts or return to Overview. The Passport supports up to five other accounts.

The account owner with management access can also choose Find player to link for two existing directory records. Without an editable Passport, Add alt opens that search directly. Check the server and ID before choosing the main and selecting Link accounts. The saved relationship appears on both profiles. This does not grant access or update Discord.

Apply the profile_manual_alts migration before the web change. To roll back the interface, revert the web change and retain existing account data. The extra response fields are optional for older clients.
