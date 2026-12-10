# Shared Passport statistics

Apply `supabase/migrations/20261210233050_passport_shared_player_stats.sql` after `backend/leader-passport-editing.sql`, then publish this portal and the matching `nova-sapphire` member-site change. No Edge Function redeploy is needed: the existing save actions already forward the data object. New form inputs are gated by `sharedStatsSupported`.

The shared fields are `power` (THP in millions), `profession` (numeric profession level), `kills`, and `hqLevel`. Passport `totalHeroPower` uses whole points and `professionLevel` is separate from the Engineer/War Leader `profession` choice. Member and R4 saves update the shared fields in the same transaction. Other player-record writers refresh the current Passport and realtime event, increment its revision, and append a historical snapshot. Previously opened forms receive a revision conflict. The Win Win trigger skips updates whose Engineer/War Leader eligibility is unchanged, avoiding repeated full-roster scans during reconciliation and statistic edits; skill, profession-type and membership changes still recalculate pairs.

The one-time reconciliation uses submitted THP for current NvSP members, carries existing profession level/kills/HQ into their Passport, and leaves older snapshots unchanged. Preflight found 97 submitted Passports, 94 THP mismatches, and no existing values for the three new Passport fields. No Passport is created for members without a submission. Only affected statistics and their metadata are retained in the private, RLS-enabled `passport_stat_reconciliations` table.

## Verification

- Run the Passport workflow's JavaScript and four PGlite suites.
- The shared-stat suite covers both save directions, full-unit THP accuracy, zero and null values, old clients, optimistic revisions, realtime consistency, idempotent reconciliation, unchanged history, and denied direct function execution.
- Set `LIVE_INTAKE_SQL` to an independently retrieved current handler definition to rehearse the fail-closed function patch against deployed code using fictional records.
- After release, compare the four root values against `shared_passport_stats(payload)` for all submitted current NvSP members, check both forms, and confirm Pages deployments succeeded.

## Recovery

The migration aborts atomically if the deployed handler differs from its expected anchors. Reapplying it does not repeat the data reconciliation. For a frontend regression, revert the frontend PRs while keeping the backward-compatible database patch. Database recovery requires a targeted corrective migration: lock portal control before player rows, inspect `before_stats`/`after_stats`, restore only affected fields whose current values still match the reconciliation, and publish a fresh revision and snapshot. Do not overwrite newer member updates or delete historical snapshots. The pre-deployment handler definition is retained in the operator's local deployment backups; do not replace it blindly if other backend changes have since been applied.
